@description('デプロイ先の場所 (例: japaneast)')
param location string

@description('App Service Plan 名称')
param appServicePlanName string

@description('Web App 名称 (DNS に使用)')
param appName string

@description('n8n のコンテナイメージ')
param containerImage string = 'n8nio/n8n:latest'

@description('n8n が外部公開で利用するホスト名 (例: <appName>.azurewebsites.net)')
param n8nHost string

@secure()
@description('n8n の暗号化キー (32+ 文字推奨)')
param n8nEncryptionKey string

@description('n8n のタイムゾーン')
param n8nTimezone string = 'Asia/Tokyo'

// Entra ID (App Service 認証) 用
@description('Entra ID Tenant ID (例: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)')
param tenantId string

@description('Entra ID (アプリ登録) Client ID')
param aadClientId string

@secure()
@description('Entra ID (アプリ登録) Client Secret')
param aadClientSecret string

@description('App Service 認証で全リクエストに認証を要求するか (true/false)')
param requireAuth bool = false

var sku = {
  name: 'B1'
  tier: 'Basic'
}

resource plan 'Microsoft.Web/serverfarms@2022-03-01' = {
  name: appServicePlanName
  location: location
  sku: sku
  kind: 'linux'
  properties: {
    reserved: true
  }
}

resource site 'Microsoft.Web/sites@2022-03-01' = {
  name: appName
  location: location
  kind: 'app,linux,container'
  properties: {
    serverFarmId: plan.id
    siteConfig: {
      linuxFxVersion: 'DOCKER|' + containerImage
      appSettings: [
        {
          name: 'WEBSITES_PORT'
          value: '5678'
        }
        {
          name: 'PORT'
          value: '5678'
        }
        {
          name: 'N8N_PORT'
          value: '5678'
        }
        {
          name: 'N8N_HOST'
          value: n8nHost
        }
        {
          name: 'N8N_PROTOCOL'
          value: 'https'
        }
        {
          name: 'WEBHOOK_URL'
          value: 'https://' + n8nHost
        }
        {
          name: 'N8N_ENCRYPTION_KEY'
          value: n8nEncryptionKey
        }
        {
          name: 'GENERIC_TIMEZONE'
          value: n8nTimezone
        }
        {
          name: 'NODE_ENV'
          value: 'production'
        }
        {
          name: 'N8N_DIAGNOSTICS_ENABLED'
          value: 'false'
        }
        {
          name: 'N8N_USER_FOLDER'
          value: '/home/node/.n8n'
        }
        {
          name: 'WEBSITES_CONTAINER_START_TIME_LIMIT'
          value: '1800'
        }
      ]
      alwaysOn: true
      ftpsState: 'FtpsOnly'
      http20Enabled: true
      websocketsEnabled: true
    }
    httpsOnly: true
  }
}

// App Service Authentication (authSettingsV2)
resource auth 'Microsoft.Web/sites/config@2022-03-01' = {
  name: '${appName}/authsettingsV2'
  properties: {
    platform: {
      enabled: true
      runtimeVersion: '~1'
    }
    globalValidation: {
      requireAuthentication: requireAuth
      unauthenticatedClientAction: requireAuth ? 'RedirectToLoginPage' : 'AllowAnonymous'
    }
    login: {
      tokenStore: {
        enabled: true
      }
    }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          openIdIssuer: 'https://login.microsoftonline.com/${tenantId}/v2.0'
          clientId: aadClientId
          clientSecretSettingName: 'AAD_CLIENT_SECRET'
        }
        login: {
          loginParameters: [
            'domain_hint=organizations'
          ]
        }
        validation: {
          allowedAudiences: [
            'api://${aadClientId}',
            'api://$appName',
            aadClientId
          ]
        }
      }
    }
  }
  dependsOn: [ site ]
}

// AAD クライアントシークレットは App Settings に格納
resource aadSecretSetting 'Microsoft.Web/sites/config@2022-03-01' = {
  name: '${appName}/appsettings'
  properties: {
    AAD_CLIENT_SECRET: aadClientSecret
  }
  dependsOn: [ site ]
}

output webAppUrl string = 'https://' + n8nHost
