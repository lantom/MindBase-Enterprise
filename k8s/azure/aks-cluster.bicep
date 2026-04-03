param location string = resourceGroup().location
param clusterName string = 'aks-mindbase'
param nodeCount int = 1
param nodeVmSize string = 'Standard_D2s_v3'

resource aks 'Microsoft.ContainerService/managedClusters@2024-02-01' = {
  name: clusterName
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    dnsPrefix: clusterName
    agentPoolProfiles: [
      {
        name: 'default'
        count: nodeCount
        vmSize: nodeVmSize
        osType: 'Linux'
        mode: 'System'
        enableAutoScaling: true
        minCount: 1
        maxCount: 3
      }
    ]
    networkProfile: { networkPlugin: 'azure', loadBalancerSku: 'standard' }
  }
}

output clusterName string = aks.name
output kubeconfig string = listClusterAdminCredential(aks.id, aks.apiVersion).kubeconfigs[0].value
