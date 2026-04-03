param location string = resourceGroup().location
param serverName string = 'pg-mindbase'
param adminLogin string = 'mindbaseadmin'
@secure()
param adminPassword string
param skuName string = 'Standard_B1ms'
param storageSizeGb int = 32

resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2023-06-01-preview' = {
  name: serverName
  location: location
  sku: {
    name: skuName
    tier: 'Burstable'
  }
  properties: {
    administratorLogin: adminLogin
    administratorLoginPassword: adminPassword
    storage: { storageSizeGB: storageSizeGb }
    version: '16'
    backup: { backupRetentionDays: 7 }
  }
}

resource pgvectorExtension 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2023-06-01-preview' = {
  parent: postgres
  name: 'azure.extensions'
  properties: {
    value: 'vector'
    source: 'user-override'
  }
}

resource database 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2023-06-01-preview' = {
  parent: postgres
  name: 'mindbase'
  properties: { charset: 'UTF8', collation: 'en_US.utf8' }
}

output connectionString string = 'postgresql://${adminLogin}@${serverName}:password@${serverName}.postgres.database.azure.com/mindbase?sslmode=require'
