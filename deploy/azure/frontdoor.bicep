// Front Door in front of production. Two jobs: it carries the real address,
// and it carries the rate limit on the two invite routes, which Container Apps
// cannot do on its own.
//
// Standard, not Premium. Premium adds managed rule sets and bot protection;
// the rate limit this needs is a custom rule, which Standard has.

param location string = 'global'
param profileName string = 'afd-genius-prod'
param customDomain string = 'genius.kelelecollective.org'

@description('The container app this sits in front of, as a host name.')
param originHost string

@description('log-fikia-shared, so the access log can be read and counted.')
param workspaceResourceId string

@description('What Front Door writes into X-Origin-Secret. Comes from the key vault through frontdoor.bicepparam, so it is never on a command line.')
@secure()
param originSecret string

var tags = {
  project: 'genius'
  env: 'prod'
  owner: 'fikia'
}

var domainResourceName = replace(customDomain, '.', '-')

resource profile 'Microsoft.Cdn/profiles@2023-05-01' = {
  name: profileName
  location: location
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
}

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2023-05-01' = {
  parent: profile
  name: 'genius-prod'
  location: location
  tags: tags
  properties: {
    enabledState: 'Enabled'
  }
}

resource originGroup 'Microsoft.Cdn/profiles/originGroups@2023-05-01' = {
  parent: profile
  name: 'web'
  properties: {
    loadBalancingSettings: {
      sampleSize: 4
      successfulSamplesRequired: 3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath: '/api/health'
      probeRequestType: 'GET'
      probeProtocol: 'Https'
      probeIntervalInSeconds: 60
    }
  }
}

resource origin 'Microsoft.Cdn/profiles/originGroups/origins@2023-05-01' = {
  parent: originGroup
  name: 'ca-genius-web-prod'
  properties: {
    hostName: originHost
    httpsPort: 443
    // Container Apps decides which app a request is for by its Host header,
    // so this has to stay the container app's own name. The address people
    // type reaches the app through SITE_URL, which is set separately.
    originHostHeader: originHost
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
    enforceCertificateNameCheck: true
  }
}

// The app refuses the invite routes unless a request carries this header.
// Overwrite, not Append: a caller who sends a header of their own has it
// replaced. Note that Front Door keeps the value as plain text, so anyone
// who can read this profile in Azure can read it.
resource originRules 'Microsoft.Cdn/profiles/ruleSets@2023-05-01' = {
  parent: profile
  name: 'origin'
}

resource originSecretRule 'Microsoft.Cdn/profiles/ruleSets/rules@2023-05-01' = {
  parent: originRules
  name: 'OriginSecret'
  properties: {
    order: 1
    conditions: []
    actions: [
      {
        name: 'ModifyRequestHeader'
        parameters: {
          typeName: 'DeliveryRuleHeaderActionParameters'
          headerAction: 'Overwrite'
          headerName: 'X-Origin-Secret'
          value: originSecret
        }
      }
    ]
    matchProcessingBehavior: 'Continue'
  }
}

resource domain 'Microsoft.Cdn/profiles/customDomains@2023-05-01' = {
  parent: profile
  name: domainResourceName
  properties: {
    hostName: customDomain
    tlsSettings: {
      certificateType: 'ManagedCertificate'
      minimumTlsVersion: 'TLS12'
    }
  }
}

resource route 'Microsoft.Cdn/profiles/afdEndpoints/routes@2023-05-01' = {
  parent: endpoint
  name: 'default'
  properties: {
    customDomains: [
      {
        id: domain.id
      }
    ]
    originGroup: {
      id: originGroup.id
    }
    ruleSets: [
      {
        id: originRules.id
      }
    ]
    supportedProtocols: [ 'Http', 'Https' ]
    patternsToMatch: [ '/*' ]
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    httpsRedirect: 'Enabled'
    enabledState: 'Enabled'
    // No caching. Every page here renders per request on purpose, and a cached
    // signed in page would be served to the next person.
  }
  dependsOn: [ origin, originSecretRule ]
}

resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2022-05-01' = {
  name: 'wafgeniusprod'
  location: location
  tags: tags
  sku: {
    name: 'Standard_AzureFrontDoor'
  }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: 'Prevention'
      // 429 rather than the default 403, because that is what a person who
      // has tried too often should be told, and it is what the join screen
      // already knows how to read.
      customBlockResponseStatusCode: 429
      customBlockResponseBody: base64('Too many tries. Please wait a minute and try again.')
    }
    customRules: {
      rules: [
        {
          name: 'InviteRateLimit'
          priority: 100
          enabledState: 'Enabled'
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          // Five a minute per address, which is what the invites spec asks
          // for. Guessing a code is hopeless anyway (31 to the power of 8 is
          // about 850 billion): this caps what a stranger can spend, because
          // both routes answer without a sign-in and each one costs a
          // Firestore read. Front Door counts per server, so this is a rough
          // shield. The app keeps the exact count.
          rateLimitThreshold: 5
          matchConditions: [
            {
              matchVariable: 'RequestUri'
              operator: 'Contains'
              negateCondition: false
              transforms: [ 'Lowercase' ]
              matchValue: [
                '/api/invites/check'
                '/api/invites/redeem'
              ]
            }
          ]
          action: 'Block'
        }
      ]
    }
  }
}

resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2023-05-01' = {
  parent: profile
  name: 'invite-rate-limit'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: {
        id: waf.id
      }
      associations: [
        {
          domains: [
            {
              id: domain.id
            }
            {
              id: endpoint.id
            }
          ]
          patternsToMatch: [ '/*' ]
        }
      ]
    }
  }
}

// Without this the access log is not kept anywhere, and the normal use half of
// the rate limit test has nothing real to count.
resource diagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'to-log-fikia-shared'
  scope: profile
  properties: {
    workspaceId: workspaceResourceId
    logs: [
      {
        category: 'FrontDoorAccessLog'
        enabled: true
      }
      {
        category: 'FrontDoorWebApplicationFirewallLog'
        enabled: true
      }
    ]
  }
}

output endpointHostName string = endpoint.properties.hostName
output frontDoorId string = profile.properties.frontDoorId
output domainValidationToken string = domain.properties.validationProperties.validationToken
output domainValidationState string = domain.properties.domainValidationState
