import type { AuthUser } from './auth.js';

export interface ToolCallRecord {
  name: string;
  arguments: Record<string, unknown>;
  endpoint: string;
  summary: string;
}

export interface AgentResult {
  answer: string;
  mode: 'llm' | 'local';
  toolCalls: ToolCallRecord[];
  tasks: unknown[];
}

const STATUS_LABEL: Record<string, string> = {
  pending: '待扫码认定',
  in_progress: '接送中',
  completed: '已完成',
  cancelled: '已取消',
};

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'query_tasks',
      description: '查询校车接送任务列表，可按状态、关键字过滤。司机身份下只能查询本人任务。',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled', 'all'], description: '任务状态' },
          keyword: { type: 'string', description: '任务编号、车牌、司机姓名或路线名称关键字' },
          limit: { type: 'number', description: '最多返回条数，默认 20' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_task_detail',
      description: '按任务 ID 查询单个任务的详细信息，包括路线、轨迹与偏离报警。',
      parameters: {
        type: 'object',
        properties: { task_id: { type: 'number', description: '任务 ID' } },
        required: ['task_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_alarms',
      description: '查询路线偏离报警记录。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_analytics',
      description: '查询任务统计汇总，包括完成率、各司机/路线任务量与偏离次数。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_routes',
      description: '查询所有运行路线及途经点。',
      parameters: { type: 'object', properties: {} },
    },
  },
];

async function callDatabaseApi(
  endpoint: string,
  token: string,
  port: number,
  cookie: string
): Promise<Record<string, unknown>> {
  const url = `http://127.0.0.1:${port}/api${endpoint}`;
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'X-Auth-Token': token };
  if (cookie) headers.Cookie = cookie;
  const resp = await fetch(url, { headers });
  return (await resp.json()) as Record<string, unknown>;
}

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  token: string,
  port: number,
  cookie: string
): Promise<{ endpoint: string; data: Record<string, unknown>; summary: string; tasks: unknown[] }> {
  let endpoint = '';
  let tasks: unknown[] = [];
  let summary = '';
  switch (name) {
    case 'query_tasks': {
      const q = new URLSearchParams();
      if (args.status && args.status !== 'all') q.set('status', String(args.status));
      if (args.keyword) q.set('keyword', String(args.keyword));
      q.set('limit', String(args.limit || 20));
      endpoint = `/tasks?${q.toString()}`;
      const data = await callDatabaseApi(endpoint, token, port, cookie);
      tasks = (data.items as unknown[]) || [];
      summary = `查询到 ${tasks.length} 条任务`;
      return { endpoint, data, summary, tasks };
    }
    case 'get_task_detail': {
      endpoint = `/tasks/${Number(args.task_id)}`;
      const data = await callDatabaseApi(endpoint, token, port, cookie);
      tasks = data.id ? [data] : [];
      summary = data.id ? `任务 ${data.task_no} 详情` : '未找到该任务';
      return { endpoint, data, summary, tasks };
    }
    case 'get_alarms': {
      endpoint = '/alarms';
      const data = await callDatabaseApi(endpoint, token, port, cookie);
      summary = `查询到 ${((data.items as unknown[]) || []).length} 条偏离报警`;
      return { endpoint, data, summary, tasks };
    }
    case 'get_analytics': {
      endpoint = '/tasks/analytics/summary';
      const data = await callDatabaseApi(endpoint, token, port, cookie);
      summary = `任务总数 ${data.total}，完成率 ${data.completion_rate}%`;
      return { endpoint, data, summary, tasks };
    }
    case 'get_routes': {
      endpoint = '/routes';
      const data = await callDatabaseApi(endpoint, token, port, cookie);
      summary = `查询到 ${((data.items as unknown[]) || []).length} 条路线`;
      return { endpoint, data, summary, tasks };
    }
    default:
      throw new Error(`未知工具: ${name}`);
  }
}

function detectStatus(q: string): string {
  if (/待认定|未认定|待扫码|未开始/.test(q)) return 'pending';
  if (/进行中|执行中|正在|在路上|接送中/.test(q)) return 'in_progress';
  if (/已完成|完成|结束|历史/.test(q)) return 'completed';
  if (/取消/.test(q)) return 'cancelled';
  return 'all';
}

function localAnswer(question: string, dataList: Array<{ endpoint: string; data: Record<string, unknown>; tasks: unknown[] }>, user: AuthUser): string {
  const who = user.role === 'driver' ? `${user.displayName}师傅` : '管理员';
  const parts: string[] = [];
  for (const { endpoint, data, tasks } of dataList) {
    if (endpoint.startsWith('/tasks/analytics')) {
      parts.push(
        `系统共 ${data.total} 条接送任务：待认定 ${data.pending} 条、进行中 ${data.in_progress} 条、已完成 ${data.completed} 条，完成率 ${data.completion_rate}%，累计偏离报警 ${data.alarm_total} 次。`
      );
    } else if (endpoint.startsWith('/alarms')) {
      const items = (data.items as Array<{ message: string; task_no: string }>) || [];
      parts.push(
        items.length
          ? `共 ${items.length} 条偏离报警，最近一条：${items[0].task_no} ${items[0].message}。`
          : '当前没有路线偏离报警记录。'
      );
    } else if (endpoint.startsWith('/routes')) {
      const items = (data.items as Array<{ name: string; distance_km: number }>) || [];
      parts.push(`现有 ${items.length} 条运行路线：${items.map((r) => `${r.name}（${r.distance_km}km）`).join('、')}。`);
    } else if (endpoint.startsWith('/tasks/')) {
      const t = data;
      parts.push(
        `任务 ${t.task_no}：${t.route_name} / ${t.plate_no} / 司机 ${t.driver_name}，状态「${STATUS_LABEL[String(t.status)] || t.status}」，计划 ${t.planned_start} 至 ${t.planned_end}，偏离 ${t.deviation_count} 次。`
      );
    } else if (endpoint.startsWith('/tasks?')) {
      const items = tasks as Array<{
        task_no: string; route_name: string; plate_no: string; planned_start: string; planned_end: string; status: string; deviation_count: number;
      }>;
      if (!items.length) {
        parts.push('没有查询到符合条件的接送任务。');
      } else {
        const lines = items
          .slice(0, 8)
          .map(
            (t, i) =>
              `${i + 1}. ${t.task_no}｜${t.route_name}｜${t.plate_no}｜${t.planned_start.slice(5, 16)}~${t.planned_end.slice(11, 16)}｜${STATUS_LABEL[t.status] || t.status}${t.deviation_count ? `｜偏离${t.deviation_count}次` : ''}`
          );
        parts.push(`为您查到 ${items.length} 条任务：\n${lines.join('\n')}`);
        if (items.length > 8) parts.push(`（仅展示前 8 条，其余 ${items.length - 8} 条可在任务列表中查看）`);
      }
    }
  }
  return `${who}，根据数据库实时查询结果：\n\n${parts.join('\n\n')}`;
}

export async function runAgent(
  question: string,
  token: string,
  port: number,
  user: AuthUser,
  cookie: string = ''
): Promise<AgentResult> {
  const toolCalls: ToolCallRecord[] = [];
  const collected: Array<{ endpoint: string; data: Record<string, unknown>; tasks: unknown[] }> = [];

  const apiKey = process.env.LLM_API_KEY || '';
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';
  const hasLlm = Boolean(apiKey) && !apiKey.includes('Please apply for your own');

  if (hasLlm) {
    try {
      const messages: Array<Record<string, unknown>> = [
        {
          role: 'system',
          content:
            `你是校车接送任务管理系统的智能查询 Agent。当前用户：${user.displayName}（${user.role === 'driver' ? '司机，仅可查询本人任务' : '管理员，可查询全部任务'}）。` +
            '所有任务数据必须通过调用工具访问数据库 API 获得，禁止编造数据。回答使用简洁中文，列出任务编号、路线、校车、时间与状态。',
        },
        { role: 'user', content: question },
      ];
      let finalAnswer = '';
      for (let round = 0; round < 4; round++) {
        const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: 'auto', temperature: 0.2 }),
        });
        if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}`);
        const json = (await resp.json()) as {
          choices: Array<{ message: { content?: string; tool_calls?: Array<{ id: string; function: { name: string; arguments: string } }> } }>;
        };
        const msg = json.choices?.[0]?.message;
        if (!msg) throw new Error('LLM 响应为空');
        if (msg.tool_calls?.length) {
          messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
          for (const call of msg.tool_calls) {
            const args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
            const res = await executeTool(call.function.name, args, token, port, cookie);
            toolCalls.push({ name: call.function.name, arguments: args, endpoint: res.endpoint, summary: res.summary });
            collected.push(res);
            messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(res.data).slice(0, 6000) });
          }
        } else {
          finalAnswer = msg.content || '';
          break;
        }
      }
      if (finalAnswer) {
        return { answer: finalAnswer, mode: 'llm', toolCalls, tasks: collected.flatMap((c) => c.tasks) };
      }
    } catch {
      // 大模型不可用时降级为本地工具调度 Agent
    }
  }

  // 本地工具调度 Agent：意图识别 → 调用数据库 API → 组织回答
  const status = detectStatus(question);
  const plan: Array<{ name: string; args: Record<string, unknown> }> = [];
  if (/统计|汇总|完成率|多少条|分析/.test(question)) {
    plan.push({ name: 'get_analytics', args: {} });
  } else if (/偏离|报警|异常/.test(question)) {
    plan.push({ name: 'get_alarms', args: {} });
  } else if (/路线|途经点|站点/.test(question)) {
    plan.push({ name: 'get_routes', args: {} });
  } else {
    const idMatch = question.match(/#?(\d{6,})/);
    if (idMatch && /详情|编号|SB/i.test(question)) {
      plan.push({ name: 'get_task_detail', args: { task_id: Number(idMatch[1]) } });
    } else {
      plan.push({ name: 'query_tasks', args: { status, limit: 20 } });
      if (status !== 'all' && /一共有|全部|所有/.test(question)) {
        plan.push({ name: 'get_analytics', args: {} });
      }
    }
  }
  if (!plan.length) plan.push({ name: 'query_tasks', args: { status: 'all', limit: 20 } });

  for (const step of plan) {
    const res = await executeTool(step.name, step.args, token, port, cookie);
    toolCalls.push({ name: step.name, arguments: step.args, endpoint: res.endpoint, summary: res.summary });
    collected.push(res);
  }
  return {
    answer: localAnswer(question, collected, user),
    mode: 'local',
    toolCalls,
    tasks: collected.flatMap((c) => c.tasks),
  };
}
