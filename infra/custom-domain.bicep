@description('デプロイ先の場所 (例: japaneast)')
param location string

@description('Web App 名称')
param appName string

@description('App Service Plan のリソース ID')
param serverFarmResourceId string

@description('バインドするカスタムドメイン (例: n8n.example.com)')
param hostname string

@secure()
@description('PFX 証明書の Base64')
param pfxBlob string

@secure()
@description('PFX パスワード')
param pfxPassword string

var certName = replace('${appName}-${hostname}-cert', '.', '-')

resource cert 'Microsoft.Web/certificates@2022-03-01' = {
  name: certName
  location: location
  properties: {
    pfxBlob: pfxBlob
    password: pfxPassword
    serverFarmId: serverFarmResourceId
  }
}

resource binding 'Microsoft.Web/sites/hostnameBindings@2022-03-01' = {
  name: '${appName}/${hostname}'
  properties: {
    sslState: 'SniEnabled'
    thumbprint: cert.properties.thumbprint
  }
  dependsOn: [ cert ]
}

