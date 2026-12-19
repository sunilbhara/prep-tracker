/** Company name (as saved in Cadence) to its main website, used to fetch the logo. Unknown names show initials. */
export const COMPANY_DOMAINS: Record<string, string> = {
  'Abnormal Security': 'abnormalsecurity.com', Adobe: 'adobe.com', Affordmate: 'affordmate.com', Agoda: 'agoda.com',
  AirBnB: 'airbnb.com', Akamai: 'akamai.com', Alphonso: 'alphonso.tv', Amazon: 'amazon.com',
  'American Express': 'americanexpress.com', AngelOne: 'angelone.in', Appcues: 'appcues.com', AppDynamics: 'appdynamics.com',
  Apple: 'apple.com', Arcesium: 'arcesium.com', Arkency: 'arkency.com', ARM: 'arm.com', Atlan: 'atlan.com',
  Atlassian: 'atlassian.com', Autodesk: 'autodesk.com', Automattic: 'automattic.com', Aviso: 'aviso.com',
  Awesomemotive: 'awesomemotive.com', Beekeeper: 'beekeeper.io', Blackbuck: 'blackbuck.com', Bloomreach: 'bloomreach.com',
  Bold: 'bold.com', 'Booking.com': 'booking.com', Broadcom: 'broadcom.com', BrowserStack: 'browserstack.com',
  Buffer: 'buffer.com', Canonical: 'canonical.com', 'Cash App': 'cash.app', 'Cengage Group': 'cengagegroup.com',
  Census: 'getcensus.com', Chargebee: 'chargebee.com', Ciena: 'ciena.com', Cisco: 'cisco.com', Citrix: 'cloud.com',
  Cloudbeds: 'cloudbeds.com', Cloudflare: 'cloudflare.com', Codenation: 'codenation.co.in', Cohesity: 'cohesity.com',
  Coinbase: 'coinbase.com', Compass: 'compass.com', Confluent: 'confluent.io', Constructor: 'constructor.io',
  Contra: 'contra.com', CRED: 'cred.club', CrowdStrike: 'crowdstrike.com', 'Cure Fit': 'cult.fit',
  Databricks: 'databricks.com', Datadog: 'datadoghq.com', 'DE Shaw': 'deshaw.com', 'DealHub.io': 'dealhub.io',
  Deltek: 'deltek.com', 'Deutsche Bank': 'db.com', DigitalOcean: 'digitalocean.com', Directi: 'directi.com',
  Docker: 'docker.com', DocuSign: 'docusign.com', Doist: 'doist.com', Dream11: 'dreamsports.group', Druva: 'druva.com',
  DuckDuckGo: 'duckduckgo.com', eBay: 'ebay.com', Expedia: 'expediagroup.com', Faire: 'faire.com', Flipkart: 'flipkart.com',
  Freshworks: 'freshworks.com', 'Funded.club': 'funded.club', GitLab: 'gitlab.com', Gojek: 'gojek.com',
  'Goldman Sachs': 'goldmansachs.com', Google: 'google.com', Grab: 'grab.com', Groww: 'groww.in', Harness: 'harness.io',
  HashedIn: 'hashedin.com', Hasura: 'hasura.io', HealthifyMe: 'healthifyme.com', 'hims & hers': 'forhims.com',
  Indeed: 'indeed.com', Inmobi: 'inmobi.com', Instabase: 'instabase.com', Intel: 'intel.com', Intrado: 'intrado.com',
  Intuit: 'intuit.com', iVisa: 'ivisa.com', 'Jenius Bank': 'jeniusbank.com', 'JP Morgan': 'jpmorganchase.com',
  Juspay: 'juspay.io', Kemecon: 'kemecon.com', Linkedin: 'linkedin.com', LogicGate: 'logicgate.com',
  "Lowe's India": 'lowes.com', MasterCard: 'mastercard.com', MathWorks: 'mathworks.com', 'McGraw Hill': 'mheducation.com',
  'Media.net': 'media.net', Meesho: 'meesho.com', Microsoft: 'microsoft.com', MissionWired: 'missionwired.com',
  MongoDB: 'mongodb.com', 'Morgan Stanley': 'morganstanley.com', MotorQ: 'motorq.com', Myntra: 'myntra.com',
  Navi: 'navi.com', Nutanix: 'nutanix.com', Nvidia: 'nvidia.com', Okta: 'okta.com', Optum: 'optum.com',
  Oracle: 'oracle.com', 'Palo Alto Networks': 'paloaltonetworks.com', Patreon: 'patreon.com', PayPal: 'paypal.com',
  Phonepe: 'phonepe.com', Postman: 'postman.com', Practo: 'practo.com', Quadeye: 'quadeye.com', Qualcomm: 'qualcomm.com',
  Quantum: 'quantum.com', Qubole: 'qubole.com', 'Quest Software': 'quest.com', Razorpay: 'razorpay.com',
  'Rec Room': 'recroom.com', Redhat: 'redhat.com', Renaissance: 'renaissance.com', Rippling: 'rippling.com',
  Rubrik: 'rubrik.com', Salesforce: 'salesforce.com', Samsung: 'samsung.com', 'SAP Labs': 'sap.com',
  ServiceNow: 'servicenow.com', Sharechat: 'sharechat.com', Shopify: 'shopify.com', 'Siemens EDA': 'siemens.com',
  Slack: 'slack.com', Slice: 'sliceit.com', Smallcase: 'smallcase.com', Snowflake: 'snowflake.com', Sorcero: 'sorcero.com',
  Sprinklr: 'sprinklr.com', Stripe: 'stripe.com', Sumologic: 'sumologic.com', Swiggy: 'swiggy.com', Symetra: 'symetra.com',
  Target: 'target.com', Tekion: 'tekion.com', 'Texas Instruments': 'ti.com', ThoughtSpot: 'thoughtspot.com',
  Thoughtworks: 'thoughtworks.com', 'Tower Research': 'tower-research.com', Twilio: 'twilio.com', Uber: 'uber.com',
  Udaan: 'udaan.com', Uplers: 'uplers.com', Upstart: 'upstart.com', Upwork: 'upwork.com',
  'Urban Company': 'urbancompany.com', UserGems: 'usergems.com', 'VAST Data': 'vastdata.com', VGS: 'verygoodsecurity.com',
  Visa: 'visa.com', Vizury: 'vizury.com', 'Walmart Global Tech': 'walmart.com', Wayfair: 'wayfair.com',
  'Wells Fargo': 'wellsfargo.com', Whatfix: 'whatfix.com', Workday: 'workday.com', Workera: 'workera.ai',
  Workiva: 'workiva.com', 'World Quant': 'worldquant.com', Xapobank: 'xapobank.com', Zepto: 'zeptonow.com',
  Zeta: 'zeta.tech', Zoho: 'zoho.com', Zomato: 'zomato.com', Zscaler: 'zscaler.com',
  Honeywell: 'honeywell.com', Citi: 'citi.com', 'BNP Paribas': 'bnpparibas.com', Walmart: 'walmart.com',
}

const LOWER = new Map(Object.entries(COMPANY_DOMAINS).map(([k, v]) => [k.toLowerCase(), v]))

/** Exact name first, then the name without a bracketed note: "Oracle (OCI)" finds Oracle. */
export function companyDomain(name: string): string | null {
  const n = name.trim().toLowerCase()
  return LOWER.get(n) ?? LOWER.get(n.replace(/\s*\(.*\)\s*$/, '')) ?? null
}
