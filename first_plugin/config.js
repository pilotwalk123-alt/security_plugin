// ---------------------------------------------------------------------------
// Security Daily Digest — configuration
// Edit this file to change how many items you get or which sources are used.
// If you add a feed from a NEW domain, also add that domain to
// "host_permissions" in manifest.json, then reload the extension.
// ---------------------------------------------------------------------------

export const COUNTS = {
  news: 10,
  research: 5,
  cves: 2,
  breaches: 2,
};

// Sub-folder inside your Chrome Downloads folder where files are saved.
export const SAVE_FOLDER = 'SecurityDigest';

export const NEWS_FEEDS = [
  { name: 'The Hacker News', url: 'https://feeds.feedburner.com/TheHackersNews' },
  { name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/' },
  { name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/' },
  { name: 'SecurityWeek', url: 'https://www.securityweek.com/feed/' },
  { name: 'Dark Reading', url: 'https://www.darkreading.com/rss.xml' },
  { name: 'The Record', url: 'https://therecord.media/feed' },
];

export const RESEARCH_FEEDS = [
  { name: 'PortSwigger Research', url: 'https://portswigger.net/research/rss' },
  { name: 'Google Project Zero', url: 'https://googleprojectzero.blogspot.com/feeds/posts/default' },
  { name: 'Google Security Blog', url: 'https://security.googleblog.com/feeds/posts/default' },
  { name: 'Trail of Bits', url: 'https://blog.trailofbits.com/feed/' },
  { name: 'watchTowr Labs', url: 'https://labs.watchtowr.com/rss/' },
  { name: 'Unit 42', url: 'https://unit42.paloaltonetworks.com/feed/' },
  { name: 'Check Point Research', url: 'https://research.checkpoint.com/feed/' },
  { name: 'Kaspersky Securelist', url: 'https://securelist.com/feed/' },
  { name: 'Cisco Talos', url: 'https://blog.talosintelligence.com/rss/' },
];

// CISA Known Exploited Vulnerabilities catalogue (tried in order).
export const KEV_URLS = [
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
];

// Have I Been Pwned — public list of breaches (no API key needed).
export const HIBP_URL = 'https://haveibeenpwned.com/api/v3/breaches';

// Famous exploited CVEs shown first (in this order), with their nicknames.
// After these run out, CVEs used in ransomware campaigns come next,
// then the rest of the CISA KEV catalogue.
export const FAMOUS_CVES = {
  'CVE-2021-44228': 'Log4Shell',
  'CVE-2017-0144': 'EternalBlue (WannaCry / NotPetya)',
  'CVE-2014-0160': 'Heartbleed',
  'CVE-2014-6271': 'Shellshock',
  'CVE-2021-26855': 'ProxyLogon',
  'CVE-2021-34473': 'ProxyShell',
  'CVE-2023-34362': 'MOVEit Transfer (Cl0p)',
  'CVE-2023-4966': 'Citrix Bleed',
  'CVE-2017-5638': 'Apache Struts (Equifax breach)',
  'CVE-2020-1472': 'Zerologon',
  'CVE-2021-34527': 'PrintNightmare',
  'CVE-2019-0708': 'BlueKeep',
  'CVE-2022-30190': 'Follina',
  'CVE-2022-22965': 'Spring4Shell',
  'CVE-2019-19781': 'Citrix ADC "Shitrix"',
  'CVE-2018-13379': 'Fortinet SSL VPN path traversal',
  'CVE-2019-11510': 'Pulse Secure VPN file read',
  'CVE-2020-5902': 'F5 BIG-IP TMUI RCE',
  'CVE-2021-21972': 'VMware vCenter RCE',
  'CVE-2022-26134': 'Confluence OGNL injection',
  'CVE-2023-22515': 'Confluence broken access control',
  'CVE-2023-20198': 'Cisco IOS XE web UI implant',
  'CVE-2024-3400': 'PAN-OS GlobalProtect command injection',
  'CVE-2023-46805': 'Ivanti Connect Secure auth bypass',
  'CVE-2024-1709': 'ConnectWise ScreenConnect auth bypass',
  'CVE-2023-27350': 'PaperCut MF/NG RCE',
  'CVE-2023-0669': 'GoAnywhere MFT (Cl0p)',
  'CVE-2017-11882': 'Office Equation Editor',
  'CVE-2021-40444': 'MSHTML RCE',
  'CVE-2022-1388': 'F5 BIG-IP iControl REST auth bypass',
  'CVE-2021-22205': 'GitLab ExifTool RCE',
  'CVE-2024-21762': 'FortiOS SSL VPN out-of-bounds write',
};

// Famous breaches shown first (Have I Been Pwned "Name" values).
// Names that HIBP doesn't have are simply skipped. After these run out,
// the largest verified breaches come next.
export const FAMOUS_BREACHES = [
  'Adobe', 'LinkedIn', 'MySpace', 'Dropbox', 'Canva', 'Zynga',
  'MyFitnessPal', 'AshleyMadison', 'Facebook', 'Twitter200M', 'Deezer',
  'Gravatar', 'Trello', 'Dubsmash', 'LastFM', 'Tumblr', 'Ticketmaster',
  'Equifax', 'Marriott', 'Uber', 'Twitch', 'Kickstarter', 'Patreon',
  'Disqus', 'Imgur', 'Wattpad', 'Chegg', '8fit', 'Duolingo',
];
