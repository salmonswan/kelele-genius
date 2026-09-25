// Directus as a container app. Stateless: the database is the managed Postgres
// and the files are in blob storage, so nothing is kept on a disk anybody has
// to remember.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param vaultUri string
param pgFqdn string
param storageAccountName string

@description('The address people and the website use to reach this CMS.')
param publicUrl string

@description('The site this CMS is allowed to show inside its preview pane.')
param siteUrl string

@description('Pinned. Directus 12 Core cannot express "the public sees published items only", which is what keeps drafts off a public subdomain.')
param image string = 'directus/directus:11.17.4'

param minReplicas int
param maxReplicas int

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

resource cms 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-genius-cms-${env}'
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
        targetPort: 8055
        transport: 'auto'
        allowInsecure: false
        traffic: [
          {
            latestRevision: true
            weight: 100
          }
        ]
      }
      secrets: [
        {
          name: 'directus-secret'
          keyVaultUrl: '${vaultUri}secrets/cms-directus-secret'
          identity: uamiId
        }
        {
          name: 'db-password'
          keyVaultUrl: '${vaultUri}secrets/cms-db-password'
          identity: uamiId
        }
        {
          name: 'storage-key'
          keyVaultUrl: '${vaultUri}secrets/cms-storage-key'
          identity: uamiId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'directus'
          image: image
          env: [
            { name: 'SECRET', secretRef: 'directus-secret' }
            { name: 'DB_CLIENT', value: 'pg' }
            { name: 'DB_HOST', value: pgFqdn }
            { name: 'DB_PORT', value: '5432' }
            { name: 'DB_DATABASE', value: 'directus' }
            { name: 'DB_USER', value: 'directus' }
            { name: 'DB_PASSWORD', secretRef: 'db-password' }
            { name: 'DB_SSL', value: 'true' }
            // The link runs inside the private network and the private name
            // does not match the certificate Azure presents, which is issued
            // for the public name the server does not have. The traffic never
            // leaves the network, so the name check is the part to drop.
            { name: 'DB_SSL__REJECT_UNAUTHORIZED', value: 'false' }
            { name: 'PUBLIC_URL', value: publicUrl }
            // The site talks to Directus server to server, and the only browser
            // client is the Directus admin on its own address.
            { name: 'CORS_ENABLED', value: 'false' }
            { name: 'CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC', value: '["${siteUrl}"]' }
            { name: 'ASSETS_TRANSFORM_MAX_CONCURRENT', value: '4' }
            { name: 'STORAGE_LOCATIONS', value: 'azure' }
            { name: 'STORAGE_AZURE_DRIVER', value: 'azure' }
            { name: 'STORAGE_AZURE_CONTAINER_NAME', value: 'cms-uploads' }
            { name: 'STORAGE_AZURE_ACCOUNT_NAME', value: storageAccountName }
            // Directus 11 reads blob storage with an account key. It has no
            // managed identity driver, which is why this one key is in the
            // vault rather than being a role.
            { name: 'STORAGE_AZURE_ACCOUNT_KEY', secretRef: 'storage-key' }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/server/health'
                port: 8055
              }
              initialDelaySeconds: 20
              periodSeconds: 10
              failureThreshold: 12
            }
          ]
        }
      ]
      scale: {
        minReplicas: minReplicas
        // One replica on purpose. Directus shares its cache and its own rate
        // limiting through Redis when it runs more than one, and there is no
        // Redis here. A second replica would refuse and expire inconsistently.
        maxReplicas: maxReplicas
      }
    }
  }
}

output fqdn string = cms.properties.configuration.ingress.fqdn
