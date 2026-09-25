targetScope = 'subscription'

@description('First day of the month this budget starts counting from, yyyy-MM-01.')
param startDate string

@description('Monthly ceiling in US dollars. The design estimates 80 to 120.')
param amount int = 300

param contactEmails array = [ 'ewutung@fikia.ug' ]

resource budget 'Microsoft.Consumption/budgets@2023-05-01' = {
  name: 'budget-fikia-monthly'
  properties: {
    category: 'Cost'
    amount: amount
    timeGrain: 'Monthly'
    timePeriod: {
      startDate: startDate
    }
    notifications: {
      half: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      most: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      all: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Actual'
        contactEmails: contactEmails
      }
      forecast: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: contactEmails
      }
    }
  }
}
