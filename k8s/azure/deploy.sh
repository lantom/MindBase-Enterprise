#!/bin/bash
set -euo pipefail

RESOURCE_GROUP="rg-mindbase-enterprise-showcase"
LOCATION="westeurope"
CLUSTER_NAME="aks-mindbase"
NAMESPACE="mindbase"

echo "Deploying MindBase Enterprise v5 to Azure AKS"

# 1. Deploy resource group
echo "Creating resource group..."
az deployment sub create \
  --location "$LOCATION" \
  --template-file resource-group.bicep \
  --parameters resourceGroupName="$RESOURCE_GROUP"

# 2. Deploy PostgreSQL
echo "Deploying PostgreSQL..."
PG_PASSWORD=$(openssl rand -base64 32)
az deployment group create \
  --resource-group "$RESOURCE_GROUP" \
  --template-file postgresql.bicep \
  --parameters adminPassword="$PG_PASSWORD"

# 3. Deploy AKS
echo "Deploying AKS cluster..."
az deployment group create \
  --resource-group "$RESOURCE_GROUP" \
  --template-file aks-cluster.bicep

# 4. Get AKS credentials
az aks get-credentials --resource-group "$RESOURCE_GROUP" --name "$CLUSTER_NAME" --overwrite-existing

# 5. Helm deploy
echo "Deploying via Helm..."
helm upgrade --install mindbase ../helm/mindbase \
  --namespace "$NAMESPACE" --create-namespace \
  -f ../helm/mindbase/values-azure.yaml \
  --set secrets.DATABASE_URL="$DATABASE_URL" \
  --set secrets.LLM_API_KEY="$LLM_API_KEY" \
  --set secrets.API_KEY="$API_KEY"

echo "Deployment complete!"
echo "   kubectl get pods -n $NAMESPACE"
