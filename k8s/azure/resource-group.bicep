targetScope = 'subscription'

param location string = 'westeurope'
param resourceGroupName string = 'rg-mindbase-enterprise-showcase'
param tags object = {
  project: 'mindbase-enterprise'
  version: 'v5'
  environment: 'showcase'
}

resource rg 'Microsoft.Resources/resourceGroups@2023-07-01' = {
  name: resourceGroupName
  location: location
  tags: tags
}

output resourceGroupName string = rg.name
