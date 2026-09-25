// A manual, run once job that restores a CMS database dump from inside the
// network. The password comes from the key vault through the job's own managed
// identity, so it is never an argument and never an ordinary value.

@allowed([ 'prod', 'staging' ])
param env string

param location string = 'southafricanorth'
param environmentId string
param uamiId string
param registryServer string
param image string
param vaultUri string
param pgFqdn string

var tags = {
  project: 'genius'
  env: env
  owner: 'fikia'
}

resource job 'Microsoft.App/jobs@2024-03-01' = {
  name: 'caj-genius-pgrestore-${env}'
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
      triggerType: 'Manual'
      // Half an hour is far more than this dump needs, and a job that hangs
      // is better stopped than left running.
      replicaTimeout: 1800
      replicaRetryLimit: 0
      manualTriggerConfig: {
        parallelism: 1
        replicaCompletionCount: 1
      }
      registries: [
        {
          server: registryServer
          identity: uamiId
        }
      ]
      secrets: [
        {
          name: 'db-password'
          keyVaultUrl: '${vaultUri}secrets/cms-db-password'
          identity: uamiId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'pgrestore'
          image: image
          command: [ '/bin/sh', '-c' ]
          // ON_ERROR_STOP matters: without it psql prints errors, carries on,
          // and exits 0, so a half restored database would look like a success.
          args: [ 'psql --set ON_ERROR_STOP=on -f /dump.sql && echo RESTORE_DONE' ]
          env: [
            { name: 'PGHOST', value: pgFqdn }
            { name: 'PGUSER', value: 'directus' }
            { name: 'PGDATABASE', value: 'directus' }
            { name: 'PGSSLMODE', value: 'require' }
            { name: 'PGPASSWORD', secretRef: 'db-password' }
          ]
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
        }
      ]
    }
  }
}

output jobName string = job.name
