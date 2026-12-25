export default {
  batchImageGuide: {
    title: '图片批量生成',
    description: '一次提交多条提示词，任务完成后可统一下载图片结果'
  },
  // Home Page
  home: {
    viewOnGithub: '在 GitHub 上查看',
    viewDocs: '查看文档',
    docs: '文档',
    switchToLight: '切换到浅色模式',
    switchToDark: '切换到深色模式',
    dashboard: '控制台',
    login: '登录',
    getStarted: '立即开始',
    goToDashboard: '进入控制台',
    // 新增：面向用户的价值主张
    heroSubtitle: '一个密钥，畅用多个 AI 模型',
    heroDescription: '无需管理多个订阅账号，一站式接入 Claude、GPT、Gemini 等主流 AI 服务',
    tags: {
      subscriptionToApi: '订阅转 API',
      stickySession: '会话保持',
      realtimeBilling: '按量计费'
    },
    // 用户痛点区块
    painPoints: {
      title: '你是否也遇到这些问题？',
      items: {
        expensive: {
          title: '订阅费用高',
          desc: '每个 AI 服务都要单独订阅，每月支出越来越多'
        },
        complex: {
          title: '多账号难管理',
          desc: '不同平台的账号、密钥分散各处，管理起来很麻烦'
        },
        unstable: {
          title: '服务不稳定',
          desc: '单一账号容易触发限制，影响正常使用'
        },
        noControl: {
          title: '用量无法控制',
          desc: '不知道钱花在哪了，也无法限制团队成员的使用'
        }
      }
    },
    // 解决方案区块
    solutions: {
      title: '我们帮你解决',
      subtitle: '简单三步，开始省心使用 AI'
    },
    features: {
      unifiedGateway: '一键接入',
      unifiedGatewayDesc: '获取一个 API 密钥，即可调用所有已接入的 AI 模型，无需分别申请。',
      multiAccount: '稳定可靠',
      multiAccountDesc: '智能调度多个上游账号，自动切换和负载均衡，告别频繁报错。',
      balanceQuota: '用多少付多少',
      balanceQuotaDesc: '按实际使用量计费，支持设置配额上限，团队用量一目了然。'
    },
    // 优势对比
    comparison: {
      title: '为什么选择我们？',
      headers: {
        feature: '对比项',
        official: '官方订阅',
        us: '本平台'
      },
      items: {
        pricing: {
          feature: '付费方式',
          official: '固定月费，用不完也付',
          us: '按量付费，用多少付多少'
        },
        models: {
          feature: '模型选择',
          official: '单一厂商，海内外割裂',
          us: '8 大国产模型 + 海外旗舰一站切换，按场景混用降本'
        },
        management: {
          feature: '账号管理',
          official: '每个服务单独管理',
          us: '统一密钥，一站管理'
        },
        stability: {
          feature: '服务稳定性',
          official: '单账号易触发限制',
          us: '多账号池，自动切换'
        },
        control: {
          feature: '用量控制',
          official: '无法限制',
          us: '可设配额、查明细'
        }
      }
    },
    providers: {
      title: '已支持的 AI 模型',
      description: '一个 API，多种选择',
      supported: '已支持',
      soon: '即将推出',
      claude: 'Claude',
      gemini: 'Gemini',
      antigravity: 'Antigravity',
      more: '更多'
    },
    // CTA 区块
    cta: {
      title: '准备好开始了吗？',
      description: '注册即可获得免费试用额度，体验一站式 AI 服务',
      button: '免费注册'
    },
    enterprise: {
      eyebrow: '企业级 AI 模型统一网关',
      heroTitleFallback: '三人行',
      heroSubtitleFallback: '企业级多模型 AI API 统一网关平台',
      heroLead: '面向研发团队与企业业务，通过单一端点与密钥统一调度 DeepSeek、通义千问、Kimi、智谱 GLM、MiniMax、豆包等国产模型及 Claude、GPT、Gemini、Grok 等海外旗舰模型，内置高可用路由、会话保持与细粒度成本治理。',
      keyUsageNav: '用量查询',
      secondaryCta: '查看接口文档',
      workbench: {
        title: '快速接入示例',
        endpointLabel: '统一端点',
        copy: '复制',
        copied: '已复制',
        tabs: {
          claude: 'Claude',
          openai: 'OpenAI',
          gemini: 'Gemini',
          domestic: '国产模型'
        },
        note: '仅需替换 Base URL 与 API Key，即可复用现有 SDK 与调用链路。'
      },
      flow: {
        clientLabel: '业务应用 / SDK',
        gatewayLabel: '三人行统一网关',
        routingLabel: '智能调度 · 故障转移 · 配额治理',
        upstreamLabel: 'DeepSeek · 通义千问 · Kimi · 智谱 · Claude · OpenAI · Gemini'
      },
      capabilities: {
        sectionLabel: '核心架构',
        title: '为生产环境打造的网关能力',
        subtitle: '从统一接入到用量审计，以克制而可靠的工程设计支撑团队规模化使用大模型。',
        items: {
          unifiedGateway: {
            index: '01',
            title: '统一协议网关',
            desc: '兼容 Anthropic、OpenAI、Gemini 原生协议及主流国产模型兼容接口，一套密钥与标准 SDK 无缝切换海内外模型，降低业务改造成本。'
          },
          haRouting: {
            index: '02',
            title: '高可用路由与故障转移',
            desc: '基于多上游账号池进行健康探测、负载均衡与自动切换，当单一渠道触发限流或异常时平滑转移请求。'
          },
          sessionGovernance: {
            index: '03',
            title: '会话保持与配额治理',
            desc: '支持粘性会话亲和调度以保障多轮上下文与缓存命中，并按团队、成员与 API Key 设置灵活的限额与访问控制。'
          },
          billingAudit: {
            index: '04',
            title: '实时计费与审计明细',
            desc: '按实际 Token 消耗与缓存读写精确计量，提供模型维度的调用统计、耗时记录与可追溯的用量账单。'
          }
        }
      },
      ecosystem: {
        sectionLabel: '模型生态',
        title: '海内外主流模型全量接入',
        subtitle: '国产大模型与海外旗舰模型同屏直连、统一抽象接口差异，按任务难度与成本随时切换。',
        openPlaza: '浏览模型广场',
        domesticTitle: '国产主流模型',
        domesticBadge: '08 家原生接入',
        domesticDesc: '覆盖推理、代码、长上下文与高性价比高频调用场景，全部原生协议直连。',
        globalTitle: '海外旗舰模型',
        globalBadge: '05 家原生接入',
        globalDesc: '原生支持 Anthropic、OpenAI、Gemini、Grok 协议及多模型统一路由池。',
        moreStripLabel: '持续扩展',
        moreStripText: '同时支持 Mistral、Ollama Cloud 及自定义 OpenAI 兼容聚合渠道，完整模型与实时费率请前往模型广场查看。',
        providers: {
          deepseek: { name: 'DeepSeek', vendor: '深度求索', desc: '深度推理与通用对话' },
          qwen: { name: '通义千问 Qwen', vendor: '阿里云', desc: '旗舰对话与代码生成' },
          kimi: { name: 'Kimi', vendor: '月之暗面', desc: '超长上下文与编程' },
          zhipu: { name: '智谱 GLM', vendor: '智谱 AI', desc: '中文推理与多模态' },
          minimax: { name: 'MiniMax', vendor: '稀宇科技', desc: '通用对话与多模态' },
          doubao: { name: '豆包 Doubao', vendor: '字节跳动', desc: '高性价比通用与视觉' },
          hunyuan: { name: '腾讯混元', vendor: '腾讯云', desc: '企业级中文与多模态' },
          mimo: { name: '小米 MiMo', vendor: '小米', desc: '轻量推理与高频场景' },
          claude: { name: 'Claude', vendor: 'Anthropic', desc: '复杂工程与代码推理' },
          gpt: { name: 'OpenAI / GPT', vendor: 'OpenAI', desc: '全能对话与工具调用' },
          gemini: { name: 'Gemini', vendor: 'Google', desc: '超长上下文与多模态' },
          grok: { name: 'Grok', vendor: 'xAI', desc: '实时信息与深度推理' },
          antigravity: { name: 'Antigravity', vendor: 'Unified Pool', desc: '多账号高可用智能路由池' }
        }
      },
      cta: {
        title: '开始构建统一的大模型接入层',
        description: '立即登录或创建账户，获取您的统一 API Key 并查看实时调用明细。',
        primary: '立即开始',
        secondary: '查询 Key 用量'
      },
      footer: {
        tagline: '企业级多模型 AI API 统一网关平台'
      }
    },
    footer: {
      allRightsReserved: '保留所有权利。'
    }
  },

  // 404 Not Found Page
  notFound: {
    codeLabel: 'HTTP 404',
    title: '页面不存在',
    description: '您访问的地址可能已变更、被移除，或输入有误。请返回上一页或前往可用入口。',
    goBack: '返回上一页',
    goHome: '返回首页',
    goDashboard: '进入控制台'
  },

  // Key Usage Query Page
  keyUsage: {
    title: 'API Key 用量查询',
    subtitle: '输入您的 API Key 以查看实时消费金额与使用状态',
    placeholder: 'sk-ant-mirror-xxxxxxxxxxxx',
    query: '查询',
    querying: '查询中...',
    privacyNote: '您的 Key 仅在浏览器本地处理，不会被存储',
    dateRange: '统计范围:',
    dateRangeToday: '今日',
    dateRange7d: '7 天',
    dateRange30d: '30 天',
    dateRange90d: '90 天',
    dateRangeCustom: '自定义',
    apply: '应用',
    used: '已使用',
    detailInfo: '详细信息',
    tokenStats: 'Token 统计',
    dailyDetail: '按日明细',
    modelStats: '模型用量统计',
    // Table headers
    date: '日期',
    model: '模型',
    requests: '请求数',
    inputTokens: '输入 Tokens',
    outputTokens: '输出 Tokens',
    cacheCreationTokens: '缓存创建',
    cacheReadTokens: '缓存读取',
    cacheWriteTokens: '缓存写入',
    totalTokens: '总 Tokens',
    cost: '费用',
    // Status
    quotaMode: 'Key 限额模式',
    walletBalance: '钱包余额',
    // Ring card titles
    totalQuota: '累计额度',
    limit5h: '5 小时限额',
    keyDailyQuota: '每日额度（北京时间 00:00 重置）',
    limitDaily: '日限额',
    limit7d: '7 天限额',
    limitWeekly: '周限额',
    limitMonthly: '月限额',
    // Detail rows
    remainingQuota: '剩余额度',
    expiresAt: '过期时间',
    todayExpires: '(今日到期)',
    daysLeft: '({days} 天)',
    usedQuota: '已用额度',
    resetNow: '即将重置',
    subscriptionType: '订阅类型',
    billingType: '计费方式',
    subscriptionExpires: '订阅到期',
    // Usage stat cells
    todayRequests: '今日请求',
    todayInputTokens: '今日输入',
    todayOutputTokens: '今日输出',
    todayTokens: '今日 Tokens',
    todayCacheCreation: '今日缓存创建',
    todayCacheRead: '今日缓存读取',
    todayCost: '今日费用',
    rpmTpm: 'RPM / TPM',
    totalRequests: '累计请求',
    totalInputTokens: '累计输入',
    totalOutputTokens: '累计输出',
    totalTokensLabel: '累计 Tokens',
    totalCacheCreation: '累计缓存创建',
    totalCacheRead: '累计缓存读取',
    totalCost: '累计费用',
    avgDuration: '平均耗时',
    // Messages
    enterApiKey: '请输入 API Key',
    querySuccess: '查询成功',
    queryFailed: '查询失败',
    queryFailedRetry: '查询失败，请稍后重试',
    noDailyUsage: '暂无按日用量数据',
  },

  // Setup Wizard
  setup: {
    title: 'Sub2API 安装向导',
    description: '配置您的 Sub2API 实例',
    database: {
      title: '数据库配置',
      description: '连接到您的 PostgreSQL 数据库',
      host: '主机',
      port: '端口',
      username: '用户名',
      password: '密码',
      databaseName: '数据库名称',
      sslMode: 'SSL 模式',
      passwordPlaceholder: '密码',
      ssl: {
        disable: '禁用',
        require: '要求',
        verifyCa: '验证 CA',
        verifyFull: '完全验证'
      }
    },
    redis: {
      title: 'Redis 配置',
      description: '连接到您的 Redis 服务器',
      host: '主机',
      port: '端口',
      username: '用户名（可选）',
      password: '密码（可选）',
      database: '数据库',
      usernamePlaceholder: '默认用户留空',
      passwordPlaceholder: '密码',
      enableTls: '启用 TLS',
      enableTlsHint: '连接 Redis 时使用 TLS（公共 CA 证书）'
    },
    admin: {
      title: '管理员账户',
      description: '创建您的管理员账户',
      email: '邮箱',
      password: '密码',
      confirmPassword: '确认密码',
      passwordPlaceholder: '至少 8 个字符',
      confirmPasswordPlaceholder: '确认密码',
      passwordMismatch: '密码不匹配'
    },
    ready: {
      title: '准备安装',
      description: '检查您的配置并完成安装',
      database: '数据库',
      redis: 'Redis',
      adminEmail: '管理员邮箱'
    },
    status: {
      testing: '测试中...',
      success: '连接成功',
      testConnection: '测试连接',
      installing: '安装中...',
      completeInstallation: '完成安装',
      completed: '安装完成！',
      redirecting: '正在跳转到登录页面...',
      restarting: '服务正在重启，请稍候...',
      timeout: '服务重启时间超出预期，请手动刷新页面。'
    }
  },

  // Common
}
