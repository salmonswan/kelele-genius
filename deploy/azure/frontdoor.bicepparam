using './frontdoor.bicep'

param originHost = readEnvironmentVariable('ORIGIN_HOST')
param workspaceResourceId = readEnvironmentVariable('WORKSPACE_ID')
param originSecret = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-prod',
  'kv-genius-prod-fikia',
  'front-door-origin-secret'
)
