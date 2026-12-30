#!/bin/bash
# Roda uma vez no Cloud Shell. Deixa este repositório subir o jogo e as regras no Firebase.
# Não cria chave nem senha: o Google confere, a cada vez, que o pedido vem deste repositório e de um dos dois ramos.
set -eu
P=rushbug-game
N=282335230114
REPO=1517014782
C=publicar@$P.iam.gserviceaccount.com
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com --project $P
gcloud iam service-accounts create publicar --project $P
sleep 15
for R in firebasehosting.admin firebaserules.admin datastore.indexAdmin serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $P --member serviceAccount:$C --role roles/$R --condition None --quiet > /dev/null
done
gcloud iam workload-identity-pools create github --location global --project $P
gcloud iam workload-identity-pools providers create-oidc rushbug --workload-identity-pool github --location global --project $P \
  --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
  --attribute-condition "assertion.repository_id=='$REPO' && assertion.ref in ['refs/heads/main','refs/heads/ciclo-completo']"
gcloud iam service-accounts add-iam-policy-binding $C --project $P --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO" --quiet > /dev/null
echo PRONTO
