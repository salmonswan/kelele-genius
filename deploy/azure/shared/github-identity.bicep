// The identity GitHub Actions signs in as. It trusts GitHub's own token for
// two named branches, so nothing has to be stored in GitHub except three
// values that are not secret.
//
// Its rights are deliberately small: push an image to the registry, and update
// the two website container apps. It cannot touch a database, a vault or a
// network.

param location string = 'southafricanorth'
param identityName string = 'id-github-genius'
param registryName string = 'crfikia'
param repository string = 'salmonswan/kelele-genius'

@description('The same repository written with its numeric owner and repository ids. This repo is opted into GitHub\'s immutable subject claims, so the token it presents carries these numbers rather than the readable names, and a credential matching only the readable form is refused. Read them with: gh api repos/<owner>/<repo> --jq \'{o: .owner.id, r: .id}\'')
param repositoryImmutable string = 'salmonswan@90113895/kelele-genius@1216919788'

var tags = {
  project: 'fikia'
  env: 'shared'
  owner: 'fikia'
}

// AcrPush: push and pull images. It cannot delete a repository.
var acrPush = '8311e382-0749-4cb8-b61a-304f252e45ec'

resource uami 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: identityName
  location: location
  tags: tags
}

// One credential per branch. A push to any other branch gets a token GitHub
// will happily issue and Azure will refuse, which is the point.
resource federatedDevelop 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-develop'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repository}:ref:refs/heads/develop'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}

resource federatedMain 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-main'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repository}:ref:refs/heads/main'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
  dependsOn: [ federatedDevelop ]
}

// The two credentials that actually match what this repository's runs present.
// The readable pair above is kept because the setting can be turned off again,
// and a credential that matches nothing costs nothing.
resource federatedDevelopImmutable 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-develop-ids'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repositoryImmutable}:ref:refs/heads/develop'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
  // Azure refuses two of these being created at once, so they go in a chain.
  dependsOn: [ federatedMain ]
}

resource federatedMainImmutable 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: uami
  name: 'github-main-ids'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:${repositoryImmutable}:ref:refs/heads/main'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
  dependsOn: [ federatedDevelopImmutable ]
}

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: registryName
}

resource pushRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(registry.id, uami.id, acrPush)
  scope: registry
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPush)
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// AcrPush alone is not enough to ask the registry to BUILD something. It is a
// data plane role: it lets a client push and pull over the registry's own API,
// and says nothing about the registry as an Azure resource. `az acr build`
// starts an ACR task, which goes through the management API, so without the
// three actions below the registry reads as "could not be found in
// subscription" even though it is right there and the identity can push to it.
//
// Contributor on the registry would also work and is one line. It is not used
// because it can delete a repository, and a deploy identity that can erase
// every image is exactly what this design set out not to build.
resource buildRole 'Microsoft.Authorization/roleDefinitions@2022-04-01' = {
  name: guid(registry.id, 'acr-build-only')
  scope: registry
  properties: {
    roleName: 'ACR build starter (${registryName})'
    description: 'Start a build in this one registry. Cannot delete a repository, and cannot see anything else.'
    type: 'CustomRole'
    assignableScopes: [ registry.id ]
    permissions: [
      {
        actions: [
          'Microsoft.ContainerRegistry/registries/read'
          'Microsoft.ContainerRegistry/registries/scheduleRun/action'
          'Microsoft.ContainerRegistry/registries/listBuildSourceUploadUrl/action'
          'Microsoft.ContainerRegistry/registries/runs/read'
          'Microsoft.ContainerRegistry/registries/runs/listLogSasUrl/action'
        ]
        notActions: []
        dataActions: []
        notDataActions: []
      }
    ]
  }
}

resource buildRoleAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(registry.id, uami.id, 'acr-build-only')
  scope: registry
  properties: {
    roleDefinitionId: buildRole.id
    principalId: uami.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output principalId string = uami.properties.principalId
output clientId string = uami.properties.clientId
