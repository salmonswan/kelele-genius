// One environment's durable infrastructure. Everything here outlives a deploy.
// The two container apps are separate templates, because they change on every
// push and this one does not.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'

param sharedResourceGroup string = 'rg-fikia-shared'
param registryName string = 'crfikia'
param workspaceName string = 'log-fikia-shared'

param kvName string
param storageName string

param vnetPrefix string
param appsSubnetPrefix string
param dbSubnetPrefix string

@description('Comes from the key vault through the .bicepparam file, so it is never on a command line.')
@secure()
param pgAdminPassword string

@description('Object id of the person who runs the deploy scripts. They upload the CMS files by hand once.')
param operatorObjectId string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

var pgName = 'pg-genius-${env}'
var uamiName = 'id-genius-${env}'
var caeName = 'cae-genius-${env}'

// Key Vault Secrets User: read a secret's value, nothing else.
var secretsUser = '4633458b-17de-408a-b874-0445c86b69e6'
// Storage Blob Data Contributor: read and write blobs, no account management.
var blobContributor = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'

// ---------------------------------------------------------------- network

resource vnet 'Microsoft.Network/virtualNetworks@2023-11-01' = {
  name: 'vnet-genius-${env}'
  location: location
  tags: tags
  properties: {
    addressSpace: {
      addressPrefixes: [ vnetPrefix ]
    }
    subnets: [
      {
        // Delegated to Container Apps. A delegated subnet holds nothing else,
        // which is why the database gets one of its own below.
        name: 'snet-apps'
        properties: {
          addressPrefix: appsSubnetPrefix
          delegations: [
            {
              name: 'containerapps'
              properties: {
                serviceName: 'Microsoft.App/environments'
              }
            }
          ]
        }
      }
      {
        name: 'snet-db'
        properties: {
          addressPrefix: dbSubnetPrefix
          delegations: [
            {
              name: 'postgres'
              properties: {
                serviceName: 'Microsoft.DBforPostgreSQL/flexibleServers'
              }
            }
          ]
        }
      }
    ]
  }
}

resource appsSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-apps'
}

resource dbSubnet 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' existing = {
  parent: vnet
  name: 'snet-db'
}

// A server with no public address still needs a name that resolves, and a
// private zone is how anything inside this network finds it.
resource pgDns 'Microsoft.Network/privateDnsZones@2020-06-01' = {
  name: '${pgName}.private.postgres.database.azure.com'
  location: 'global'
  tags: tags
}

resource pgDnsLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2020-06-01' = {
  parent: pgDns
  name: 'link-${env}'
  location: 'global'
  properties: {
    virtualNetwork: {
      id: vnet.id
    }
    registrationEnabled: false
  }
}

// --------------------------------------------------------------- database

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: pgName
  location: location
  tags: tags
  sku: {
    // The whole CMS database is about 74 MB. Burstable is the right size and
    // can be changed later without moving the data.
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '17'
    administratorLogin: 'directus'
    administratorLoginPassword: pgAdminPassword
    storage: {
      storageSizeGB: 32
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
    // Private access. There is no public address at all, so nothing outside
    // this network can reach the database even with the password.
    network: {
      delegatedSubnetResourceId: dbSubnet.id
      privateDnsZoneArmResourceId: pgDns.id
    }
    highAvailability: {
      mode: 'Disabled'
    }
  }
  dependsOn: [ pgDnsLink ]
}

resource pgDatabase 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: pg
  name: 'directus'
  properties: {
    charset: 'UTF8'
    collation: 'en_US.utf8'
  }
}

// ---------------------------------------------------------------- storage

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    // Directus serves every file itself, through /assets/<id>, so nothing
    // needs to read this container without a credential.
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource uploads 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'cms-uploads'
  properties: {
    publicAccess: 'None'
  }
}

// ---------------------------------------------------------------- identity

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: uamiName
  location: location
  tags: tags
}

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: kvName
}

resource kvRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, uami.id, secretsUser)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsUser)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource blobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, uami.id, blobContributor)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobContributor)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// The one time upload of the existing CMS files is done by a person, so that
// person needs the same right on the container.
resource operatorBlobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, operatorObjectId, blobContributor)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobContributor)
    principalId: operatorObjectId
    principalType: 'User'
  }
}

module acrPull 'acr-pull.bicep' = {
  name: 'acr-pull-${env}'
  scope: resourceGroup(sharedResourceGroup)
  params: {
    registryName: registryName
    principalId: uami.properties.principalId
  }
}

// ------------------------------------------------- container apps environment

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
  scope: resourceGroup(sharedResourceGroup)
}

resource cae 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: caeName
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: workspace.properties.customerId
        sharedKey: workspace.listKeys().primarySharedKey
      }
    }
    // Joined to the network so the apps can reach the database, which has no
    // public address. internal: false keeps their own addresses public, which
    // is what serves the site and the CMS admin.
    vnetConfiguration: {
      infrastructureSubnetId: appsSubnet.id
      internal: false
    }
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
    zoneRedundant: false
  }
}

output managedIdentityId string = uami.id
output managedIdentityClientId string = uami.properties.clientId
output environmentId string = cae.id
output vaultUri string = kv.properties.vaultUri
output storageAccountName string = storage.name
output pgFqdn string = pg.properties.fullyQualifiedDomainName
