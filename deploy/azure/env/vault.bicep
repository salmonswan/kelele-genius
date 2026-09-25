// The vault is deployed on its own, before anything else in the environment.
// Every other template reads its secrets through a parameter file, so this one
// has to exist first and cannot depend on anything.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'

@description('Globally unique. If the name is taken, add -fikia and change it in the .bicepparam file too.')
param kvName string

@description('Object id of the person who runs the deploy scripts. Without this they cannot write a secret.')
param operatorObjectId string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

// Key Vault Secrets Officer. The operator writes secrets; nothing else does.
var secretsOfficer = 'b86a8fe4-44ce-4948-aee5-eccb2c155cd7'

resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: kvName
  location: location
  tags: tags
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    tenantId: subscription().tenantId
    // Roles, not access policies. Access policies are per vault lists that
    // drift; roles are the same model as every other resource here.
    enableRbacAuthorization: true
    // Lets a .bicepparam file fetch the database password at deployment time,
    // which is what keeps that password out of every command line.
    enabledForTemplateDeployment: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
  }
}

resource operatorRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, operatorObjectId, secretsOfficer)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsOfficer)
    principalId: operatorObjectId
    principalType: 'User'
  }
}

output vaultName string = kv.name
output vaultUri string = kv.properties.vaultUri
