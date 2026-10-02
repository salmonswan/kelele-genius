// The Next.js site as a container app. The image is built elsewhere: every
// NEXT_PUBLIC_ value is inlined into the browser bundle at build time, so this
// template never sees one.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param vaultUri string
param registryServer string
param image string

@description('The address invite links point at. It has to be the address people actually use.')
param siteUrl string

param inviteSenderAddress string

@description('Addresses invites may go to. A single * means anyone. Empty refuses every send, on purpose.')
param inviteAllowlist string

@description('How the invite routes learn who is calling. front-door needs front-door-origin-secret in the vault.')
@allowed([ 'front-door', 'ingress' ])
param inviteSource string

@description('True only while the origin secret is being changed, so the app accepts the old value and the new one.')
param withPreviousOriginSecret bool = false

@description('Staging only. "true" asks search engines to stay away. On Contabo this was a line in the nginx vhost, and there is no nginx here.')
param noindex string = ''

param minReplicas int
param maxReplicas int

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

// Only production has Front Door, so only production has this secret. A
// reference to a vault entry that does not exist fails the whole deploy,
// which is why staging must not carry one.
var originSecrets = inviteSource == 'front-door' ? concat([
  {
    name: 'front-door-origin-secret'
    keyVaultUrl: '${vaultUri}secrets/front-door-origin-secret'
    identity: uamiId
  }
], withPreviousOriginSecret ? [
  {
    name: 'front-door-origin-secret-previous'
    keyVaultUrl: '${vaultUri}secrets/front-door-origin-secret-previous'
    identity: uamiId
  }
] : []) : []

var originEnv = inviteSource == 'front-door' ? concat([
  { name: 'FRONT_DOOR_ORIGIN_SECRET', secretRef: 'front-door-origin-secret' }
], withPreviousOriginSecret ? [
  { name: 'FRONT_DOOR_ORIGIN_SECRET_PREVIOUS', secretRef: 'front-door-origin-secret-previous' }
] : []) : []

resource web 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-genius-web-${env}'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${uamiId}': {}
    }
  }
  properties: {
    environmentId: environmentId
    configuration: {
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
        traffic: [
          {
            latestRevision: true
            weight: 100
          }
        ]
      }
      registries: [
        {
          server: registryServer
          identity: uamiId
        }
      ]
      secrets: concat([
        {
          name: 'firebase-service-account'
          keyVaultUrl: '${vaultUri}secrets/firebase-service-account'
          identity: uamiId
        }
        {
          name: 'azure-email-connection-string'
          keyVaultUrl: '${vaultUri}secrets/azure-email-connection-string'
          identity: uamiId
        }
        {
          name: 'cms-preview-token'
          keyVaultUrl: '${vaultUri}secrets/cms-preview-token'
          identity: uamiId
        }
        {
          name: 'cms-preview-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-preview-secret'
          identity: uamiId
        }
        {
          name: 'cms-revalidate-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-revalidate-secret'
          identity: uamiId
        }
      ], originSecrets)
    }
    template: {
      containers: [
        {
          name: 'web'
          image: image
          env: concat([
            { name: 'NODE_ENV', value: 'production' }
            // The key arrives as a value out of the vault, so no key file
            // exists on any server.
            { name: 'FIREBASE_SERVICE_ACCOUNT_JSON', secretRef: 'firebase-service-account' }
            { name: 'AZURE_EMAIL_CONNECTION_STRING', secretRef: 'azure-email-connection-string' }
            { name: 'CMS_PREVIEW_TOKEN', secretRef: 'cms-preview-token' }
            { name: 'CMS_PREVIEW_SECRET', secretRef: 'cms-preview-secret' }
            { name: 'CMS_REVALIDATE_SECRET', secretRef: 'cms-revalidate-secret' }
            { name: 'SITE_URL', value: siteUrl }
            { name: 'INVITE_SENDER_ADDRESS', value: inviteSenderAddress }
            { name: 'INVITE_EMAIL_ALLOWLIST', value: inviteAllowlist }
            { name: 'INVITE_SOURCE', value: inviteSource }
            { name: 'NOINDEX', value: noindex }
          ], originEnv)
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/api/health'
                port: 3000
              }
              initialDelaySeconds: 10
              periodSeconds: 10
              failureThreshold: 12
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        maxReplicas: maxReplicas
      }
    }
  }
}

output fqdn string = web.properties.configuration.ingress.fqdn
