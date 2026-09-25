// Everything every Fikia project shares. One registry, one logs workspace.
// Adding a project does not change this file.

param location string = 'southafricanorth'

@description('Globally unique. If taken, use crfikiashared and change it in every deploy script call.')
param registryName string = 'crfikia'

param workspaceName string = 'log-fikia-shared'

var tags = {
  project: 'fikia'
  env: 'shared'
  owner: 'fikia'
}

// Basic is enough: it supports ACR Tasks, which is what builds the images in
// Azure rather than on somebody's laptop.
resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: registryName
  location: location
  tags: tags
  sku: {
    name: 'Basic'
  }
  properties: {
    // Every pull is by managed identity. An admin user would be a password
    // in a file somewhere, which is the thing this whole layout avoids.
    adminUserEnabled: false
  }
}

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: workspaceName
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

output registryLoginServer string = registry.properties.loginServer
output workspaceName string = workspace.name
