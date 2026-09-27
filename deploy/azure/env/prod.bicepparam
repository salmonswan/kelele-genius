using './main.bicep'

param env = 'prod'
param kvName = 'kv-genius-prod-fikia'
param storageName = 'stprodgeniuscms'
param vnetPrefix = '10.30.0.0/16'
param appsSubnetPrefix = '10.30.0.0/23'
param dbSubnetPrefix = '10.30.2.0/24'
param operatorObjectId = readEnvironmentVariable('AZ_OPERATOR_OBJECT_ID')
param pgAdminPassword = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-prod',
  'kv-genius-prod-fikia',
  'cms-db-password'
)
