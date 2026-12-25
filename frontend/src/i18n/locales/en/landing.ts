export default {
  batchImageGuide: {
    title: 'Batch Image Generation',
    description: 'Submit multiple prompts in one job and download the generated images when complete'
  },
  // Home Page
  home: {
    viewOnGithub: 'View on GitHub',
    viewDocs: 'View Documentation',
    docs: 'Docs',
    switchToLight: 'Switch to Light Mode',
    switchToDark: 'Switch to Dark Mode',
    dashboard: 'Dashboard',
    login: 'Login',
    getStarted: 'Get Started',
    goToDashboard: 'Go to Dashboard',
    // User-focused value proposition
    heroSubtitle: 'One Key, All AI Models',
    heroDescription: 'No need to manage multiple subscriptions. Access Claude, GPT, Gemini and more with a single API key',
    tags: {
      subscriptionToApi: 'Subscription to API',
      stickySession: 'Session Persistence',
      realtimeBilling: 'Pay As You Go'
    },
    // Pain points section
    painPoints: {
      title: 'Sound Familiar?',
      items: {
        expensive: {
          title: 'High Subscription Costs',
          desc: 'Paying for multiple AI subscriptions that add up every month'
        },
        complex: {
          title: 'Account Chaos',
          desc: 'Managing scattered accounts and API keys across different platforms'
        },
        unstable: {
          title: 'Service Interruptions',
          desc: 'Single accounts hitting rate limits and disrupting your workflow'
        },
        noControl: {
          title: 'No Usage Control',
          desc: "Can't track where your money goes or limit team member usage"
        }
      }
    },
    // Solutions section
    solutions: {
      title: 'We Solve These Problems',
      subtitle: 'Three simple steps to stress-free AI access'
    },
    features: {
      unifiedGateway: 'One-Click Access',
      unifiedGatewayDesc: 'Get a single API key to call all connected AI models. No separate applications needed.',
      multiAccount: 'Always Reliable',
      multiAccountDesc: 'Smart routing across multiple upstream accounts with automatic failover. Say goodbye to errors.',
      balanceQuota: 'Pay What You Use',
      balanceQuotaDesc: 'Usage-based billing with quota limits. Full visibility into team consumption.'
    },
    // Comparison section
    comparison: {
      title: 'Why Choose Us?',
      headers: {
        feature: 'Comparison',
        official: 'Official Subscriptions',
        us: 'Our Platform'
      },
      items: {
        pricing: {
          feature: 'Pricing',
          official: 'Fixed monthly fee, pay even if unused',
          us: 'Pay only for what you use'
        },
        models: {
          feature: 'Model Selection',
          official: 'Single vendor, fragmented regional access',
          us: '8 domestic + global frontier models behind one key'
        },
        management: {
          feature: 'Account Management',
          official: 'Manage each service separately',
          us: 'Unified key, one dashboard'
        },
        stability: {
          feature: 'Stability',
          official: 'Single account rate limits',
          us: 'Multi-account pool, auto-failover'
        },
        control: {
          feature: 'Usage Control',
          official: 'Not available',
          us: 'Quotas & detailed analytics'
        }
      }
    },
    providers: {
      title: 'Supported AI Models',
      description: 'One API, Multiple Choices',
      supported: 'Supported',
      soon: 'Soon',
      claude: 'Claude',
      gemini: 'Gemini',
      antigravity: 'Antigravity',
      more: 'More'
    },
    // CTA section
    cta: {
      title: 'Ready to Get Started?',
      description: 'Sign up now and get free trial credits to experience seamless AI access',
      button: 'Sign Up Free'
    },
    enterprise: {
      eyebrow: 'Enterprise AI Model Gateway',
      heroTitleFallback: '三人行',
      heroSubtitleFallback: 'Enterprise Multi-Model AI API Gateway Platform',
      heroLead: 'Built for engineering teams and enterprise workloads. Route DeepSeek, Qwen, Kimi, Zhipu GLM, MiniMax, Doubao, and more domestic models alongside Claude, GPT, Gemini, and Grok through one endpoint and key.',
      keyUsageNav: 'Usage Query',
      secondaryCta: 'View API Docs',
      workbench: {
        title: 'Quick Integration',
        endpointLabel: 'Unified Endpoint',
        copy: 'Copy',
        copied: 'Copied',
        tabs: {
          claude: 'Claude',
          openai: 'OpenAI',
          gemini: 'Gemini',
          domestic: 'CN Models'
        },
        note: 'Swap only the Base URL and API Key to keep your existing SDKs and request pipelines intact.'
      },
      flow: {
        clientLabel: 'Apps / SDKs',
        gatewayLabel: '三人行 Unified Gateway',
        routingLabel: 'Smart Routing · Failover · Quota Governance',
        upstreamLabel: 'DeepSeek · Qwen · Kimi · GLM · Claude · OpenAI · Gemini'
      },
      capabilities: {
        sectionLabel: 'Core Architecture',
        title: 'Gateway Capabilities Built for Production',
        subtitle: 'From unified ingestion to usage auditing, disciplined engineering keeps multi-model operations predictable at scale.',
        items: {
          unifiedGateway: {
            index: '01',
            title: 'Unified Protocol Gateway',
            desc: 'Compatible with native Anthropic, OpenAI, and Gemini protocols plus mainstream domestic model APIs behind a single key and standard SDKs.'
          },
          haRouting: {
            index: '02',
            title: 'HA Routing & Failover',
            desc: 'Health checks, load balancing, and automatic failover across upstream account pools when a channel hits rate limits or errors.'
          },
          sessionGovernance: {
            index: '03',
            title: 'Sticky Sessions & Quota Governance',
            desc: 'Affinity routing preserves multi-turn context and cache hit rates, paired with flexible quotas and access controls per team and key.'
          },
          billingAudit: {
            index: '04',
            title: 'Real-Time Billing & Audit',
            desc: 'Accurate metering for token consumption and cache reads/writes with per-model analytics, latency records, and auditable usage logs.'
          }
        }
      },
      ecosystem: {
        sectionLabel: 'Model Ecosystem',
        title: 'Full Domestic & Global Model Coverage',
        subtitle: 'Direct unified access to leading Chinese domestic models and global frontier models through one consistent interface.',
        openPlaza: 'Explore Model Plaza',
        domesticTitle: 'Domestic Models',
        domesticBadge: '08 NATIVE',
        domesticDesc: 'Covering reasoning, coding, long-context, and high-throughput workloads with native API integration.',
        globalTitle: 'Global Frontier',
        globalBadge: '05 NATIVE',
        globalDesc: 'Native support for Anthropic, OpenAI, Gemini, Grok protocols, and unified multi-model routing pools.',
        moreStripLabel: 'EXTENSIBLE',
        moreStripText: 'Also supports Mistral, Ollama Cloud, and custom OpenAI-compatible aggregators. Visit Model Plaza for live model lists and pricing.',
        providers: {
          deepseek: { name: 'DeepSeek', vendor: 'DeepSeek', desc: 'Reasoning & general chat' },
          qwen: { name: 'Qwen', vendor: 'Alibaba Cloud', desc: 'Flagship chat & coding' },
          kimi: { name: 'Kimi', vendor: 'Moonshot AI', desc: 'Long context & coding' },
          zhipu: { name: 'Zhipu GLM', vendor: 'Zhipu AI', desc: 'Chinese reasoning & vision' },
          minimax: { name: 'MiniMax', vendor: 'MiniMax', desc: 'General chat & multimodal' },
          doubao: { name: 'Doubao', vendor: 'ByteDance', desc: 'Cost-efficient chat & vision' },
          hunyuan: { name: 'Hunyuan', vendor: 'Tencent Cloud', desc: 'Enterprise Chinese & multimodal' },
          mimo: { name: 'MiMo', vendor: 'Xiaomi', desc: 'Fast reasoning & high-QPS' },
          claude: { name: 'Claude', vendor: 'Anthropic', desc: 'Complex engineering & coding' },
          gpt: { name: 'OpenAI / GPT', vendor: 'OpenAI', desc: 'General reasoning & tools' },
          gemini: { name: 'Gemini', vendor: 'Google', desc: 'Long context & multimodal' },
          grok: { name: 'Grok', vendor: 'xAI', desc: 'Real-time & deep reasoning' },
          antigravity: { name: 'Antigravity', vendor: 'Unified Pool', desc: 'HA multi-account routing pool' }
        }
      },
      cta: {
        title: 'Start Building a Unified AI Layer',
        description: 'Sign in or create an account to provision your API key and monitor live usage.',
        primary: 'Get Started',
        secondary: 'Check Key Usage'
      },
      footer: {
        tagline: 'Enterprise Multi-Model AI API Gateway Platform'
      }
    },
    footer: {
      allRightsReserved: 'All rights reserved.'
    }
  },

  // 404 Not Found Page
  notFound: {
    codeLabel: 'HTTP 404',
    title: 'Page Not Found',
    description: 'The page you are looking for may have moved, been removed, or does not exist. Return to the previous page or continue from an available entry.',
    goBack: 'Go Back',
    goHome: 'Back to Home',
    goDashboard: 'Go to Dashboard'
  },

  // Key Usage Query Page
  keyUsage: {
    title: 'API Key Usage',
    subtitle: 'Enter your API Key to view real-time spending and usage status',
    placeholder: 'sk-ant-mirror-xxxxxxxxxxxx',
    query: 'Query',
    querying: 'Querying...',
    privacyNote: 'Your Key is processed locally in the browser and will not be stored',
    dateRange: 'Date Range:',
    dateRangeToday: 'Today',
    dateRange7d: '7 Days',
    dateRange30d: '30 Days',
    dateRange90d: '90 Days',
    dateRangeCustom: 'Custom',
    apply: 'Apply',
    used: 'Used',
    detailInfo: 'Detail Information',
    tokenStats: 'Token Statistics',
    dailyDetail: 'Daily Detail',
    modelStats: 'Model Usage Statistics',
    // Table headers
    date: 'Date',
    model: 'Model',
    requests: 'Requests',
    inputTokens: 'Input Tokens',
    outputTokens: 'Output Tokens',
    cacheCreationTokens: 'Cache Creation',
    cacheReadTokens: 'Cache Read',
    cacheWriteTokens: 'Cache Write',
    totalTokens: 'Total Tokens',
    cost: 'Cost',
    // Status
    quotaMode: 'Key Quota Mode',
    walletBalance: 'Wallet Balance',
    // Ring card titles
    totalQuota: 'Cumulative Quota',
    limit5h: '5-Hour Limit',
    keyDailyQuota: 'Daily quota (resets at 00:00 Beijing time)',
    limitDaily: 'Daily Limit',
    limit7d: '7-Day Limit',
    limitWeekly: 'Weekly Limit',
    limitMonthly: 'Monthly Limit',
    // Detail rows
    remainingQuota: 'Remaining Quota',
    expiresAt: 'Expires At',
    todayExpires: '(expires today)',
    daysLeft: '({days} days)',
    usedQuota: 'Used Quota',
    resetNow: 'Resetting soon',
    subscriptionType: 'Subscription Type',
    billingType: 'Billing Type',
    subscriptionExpires: 'Subscription Expires',
    // Usage stat cells
    todayRequests: 'Today Requests',
    todayInputTokens: 'Today Input',
    todayOutputTokens: 'Today Output',
    todayTokens: 'Today Tokens',
    todayCacheCreation: 'Today Cache Creation',
    todayCacheRead: 'Today Cache Read',
    todayCost: 'Today Cost',
    rpmTpm: 'RPM / TPM',
    totalRequests: 'Total Requests',
    totalInputTokens: 'Total Input',
    totalOutputTokens: 'Total Output',
    totalTokensLabel: 'Total Tokens',
    totalCacheCreation: 'Total Cache Creation',
    totalCacheRead: 'Total Cache Read',
    totalCost: 'Total Cost',
    avgDuration: 'Avg Duration',
    // Messages
    enterApiKey: 'Please enter an API Key',
    querySuccess: 'Query successful',
    queryFailed: 'Query failed',
    queryFailedRetry: 'Query failed, please try again later',
    noDailyUsage: 'No daily usage data',
  },

  // Setup Wizard
  setup: {
    title: 'Sub2API Setup',
    description: 'Configure your Sub2API instance',
    database: {
      title: 'Database Configuration',
      description: 'Connect to your PostgreSQL database',
      host: 'Host',
      port: 'Port',
      username: 'Username',
      password: 'Password',
      databaseName: 'Database Name',
      sslMode: 'SSL Mode',
      passwordPlaceholder: 'Password',
      ssl: {
        disable: 'Disable',
        require: 'Require',
        verifyCa: 'Verify CA',
        verifyFull: 'Verify Full'
      }
    },
    redis: {
      title: 'Redis Configuration',
      description: 'Connect to your Redis server',
      host: 'Host',
      port: 'Port',
      username: 'Username (optional)',
      password: 'Password (optional)',
      database: 'Database',
      usernamePlaceholder: 'Leave empty for default user',
      passwordPlaceholder: 'Password',
      enableTls: 'Enable TLS',
      enableTlsHint: 'Use TLS when connecting to Redis (public CA certs)'
    },
    admin: {
      title: 'Admin Account',
      description: 'Create your administrator account',
      email: 'Email',
      password: 'Password',
      confirmPassword: 'Confirm Password',
      passwordPlaceholder: 'Min 8 characters',
      confirmPasswordPlaceholder: 'Confirm password',
      passwordMismatch: 'Passwords do not match'
    },
    ready: {
      title: 'Ready to Install',
      description: 'Review your configuration and complete setup',
      database: 'Database',
      redis: 'Redis',
      adminEmail: 'Admin Email'
    },
    status: {
      testing: 'Testing...',
      success: 'Connection Successful',
      testConnection: 'Test Connection',
      installing: 'Installing...',
      completeInstallation: 'Complete Installation',
      completed: 'Installation completed!',
      redirecting: 'Redirecting to login page...',
      restarting: 'Service is restarting, please wait...',
      timeout: 'Service restart is taking longer than expected. Please refresh the page manually.'
    }
  },

  // Common
}
