using './main.bicep'

param env = 'staging'
param kvName = 'kv-genius-staging'
param storageName = 'ststaginggeniuscms'
param vnetPrefix = '10.31.0.0/16'
param appsSubnetPrefix = '10.31.0.0/23'
param dbSubnetPrefix = '10.31.2.0/24'
param operatorObjectId = readEnvironmentVariable('AZ_OPERATOR_OBJECT_ID')
param pgAdminPassword = az.getSecret(
  'db9ff67f-d735-4a59-803b-51516b5fb2a2',
  'rg-genius-staging',
  'kv-genius-staging',
  'cms-db-password'
)
