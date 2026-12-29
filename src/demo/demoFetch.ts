import {sampleGallery} from './competitorFixtures';
import { sampleCases, sampleCaseDetail } from './caseFixtures';
import { isDemoMode } from './demoMode';
import {
  DEMO_MANAGED_PLAYBOOKS,
  buildDemoAudiencePlaybookConfig,
  buildDemoAudiencePlaybookPreview,
  buildDemoCustomPlaybooks,
  buildDemoDecisionRecommendations,
  buildDemoDemandUnitInspection,
  buildDemoDemandUnitsDossiers,
  buildDemoIntelligenceDetail,
  buildDemoIntelligenceNews,
  buildDemoIntelligencePortfolio,
  buildDemoPlaybookLift,
  buildDemoPlaybookLiftPilots,
  buildDemoPlaybookSkills,
  buildDemoScoreHistory,
  buildDemoSignals,
  buildDemoTasks,
  SAMPLE_UNITS,
} from './demoFixtures';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function handleDemoRequest(url: URL, method: string): Response {
  const upperMethod = method.toUpperCase();
  const path = url.pathname;

  // Block all mutations / writes locally in read-only sample mode — zero network or provider calls.
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    return jsonResponse(
      {
        success: false,
        error:
          'Sample workspace is read-only. Saving changes, imports, and provider actions are disabled in sample mode.',
      },
      403
    );
  }

  // Auth / session (read-only sample viewer — no passwords, tokens, or live session)
  if (path === '/v1/auth/me') {
    return jsonResponse({
      role: 'viewer',
      email: 'sample-viewer@workspace.example',
      tenant_id: 'sample-workspace',
      local_workspace: true,
      sample_mode: true,
    });
  }

  // Demand units list, exact detail inspection, score history, jev decision
  if (path === '/v1/demand-units') {
    return jsonResponse(buildDemoDemandUnitsDossiers());
  }

  const scoreHistoryMatch = path.match(/^\/v1\/demand-units\/([^/]+)\/score-history$/);
  if (scoreHistoryMatch) {
    const key = decodeURIComponent(scoreHistoryMatch[1]);
    const result = buildDemoScoreHistory(key);
    return result ? jsonResponse(result) : jsonResponse({ error: 'Demand unit not found' }, 404);
  }

  const jevDecisionMatch = path.match(/^\/v1\/demand-units\/([^/]+)\/jev-decision$/);
  if (jevDecisionMatch) {
    const key = decodeURIComponent(jevDecisionMatch[1]);
    const dossier = buildDemoDemandUnitsDossiers().find(
      (d) => d.demand_unit.demand_unit_key === key
    );
    return dossier
      ? jsonResponse({ jev_decision: dossier.jev_decision })
      : jsonResponse({ error: 'Demand unit not found' }, 404);
  }

  const demandUnitDetailMatch = path.match(/^\/v1\/demand-units\/([^/]+)$/);
  if (demandUnitDetailMatch) {
    const key = decodeURIComponent(demandUnitDetailMatch[1]);
    const inspection = buildDemoDemandUnitInspection(key);
    return inspection
      ? jsonResponse(inspection)
      : jsonResponse({ error: 'Demand unit not found' }, 404);
  }

  // Tasks & Signals
  if (path === '/v1/tasks') {
    return jsonResponse(buildDemoTasks());
  }
  if (path === '/v1/signals') {
    return jsonResponse(buildDemoSignals());
  }

  // Scoring policy & configuration
  if (path === '/v1/scoring-policy') {
    return jsonResponse({
      fit: 0.35,
      intent: 0.4,
      coverage: 0.25,
      fit_percent: 35,
      intent_percent: 40,
      coverage_percent: 25,
      formula: 'fit × 0.35 + intent × 0.40 + coverage × 0.25',
      updated_at: '2026-11-15T00:00:00Z',
    });
  }
  if (path === '/v1/scoring-configuration') {
    return jsonResponse({
      policy: {
        fit: 0.35,
        intent: 0.4,
        coverage: 0.25,
        fit_percent: 35,
        intent_percent: 40,
        coverage_percent: 25,
        formula: 'fit × 0.35 + intent × 0.40 + coverage × 0.25',
        updated_at: '2026-11-15T00:00:00Z',
      },
      activity_scores: [
        { activity_type: 'pricing_page_visit', points: 25, decay_days: 30, repeat_cap: 2 },
        { activity_type: 'webinar_attended', points: 20, decay_days: 45, repeat_cap: 3 },
        { activity_type: 'sandbox_benchmark', points: 30, decay_days: 30, repeat_cap: 2 },
        { activity_type: 'content_download', points: 10, decay_days: 60, repeat_cap: 3 },
      ],
      can_edit: false,
    });
  }
  if (path === '/v1/activity-scores') {
    return jsonResponse({
      types: [
        { type: 'pricing_page_visit', label: 'Pricing page visit', source: 'marketo', points: 25 },
        { type: 'webinar_attended', label: 'Webinar attended', source: 'marketo', points: 20 },
        { type: 'sandbox_benchmark', label: 'Sandbox benchmark', source: 'marketo', points: 30 },
      ],
    });
  }
  if (path === '/v1/scoring-models') {
    const sampleDoc = {
      settings: {
        intent_window_days: 90,
        default_half_life_days: 21,
        repeat_multiplier: 0.5,
        daily_event_cap: 3,
        activity_points_cap: 100,
        normalization_scale: 100,
        exclude_bots: true,
        half_lives: { pricing_page_visit: 14, webinar_attended: 30, sandbox_benchmark: 21 },
        activity_rules: [],
        fit: {
          target_industries: ['Cloud Infrastructure', 'Biotechnology & Life Sciences', 'Logistics & Supply Chain'],
          target_technologies: ['Kubernetes', 'Snowflake', 'Marketo'],
          headcount_min: 200,
          headcount_max: 10000,
          revenue_min: 25000000,
          revenue_max: 2000000000,
          component_weights: { headcount: 25, industry: 35, revenue: 20, technology: 20 },
          minimum_known_weight: 0.5,
          tier_multipliers: { tier_1: 1.0, tier_2: 0.9, tier_3: 0.75 },
        },
        coverage: {
          recency_window_days: 45,
          role_points: { economic_buyer: 35, champion: 35, technical_evaluator: 30 },
          two_role_bonus: 10,
          three_role_bonus: 20,
        },
      },
      // The model editor accepts whole percentages, unlike the scoring policy API.
      weights: { fit: 35, intent: 40, coverage: 25 },
      activity_points: { pricing_page_visit: 25, webinar_attended: 20, sandbox_benchmark: 30 },
    };
    return jsonResponse({
      observed_events: [
        { event_type: 'pricing_page_visit', label: 'Pricing page visit', events: 14 },
        { event_type: 'webinar_attended', label: 'Webinar attended', events: 9 },
        { event_type: 'sandbox_benchmark', label: 'Sandbox benchmark', events: 7 },
      ],
      models: [
        {
          model_id: 'sample-default-v1',
          name: 'Dual Motion Sample Model (read-only)',
          description: 'Read-only sample composite weighting (35% fit / 40% intent / 25% coverage).',
          revision: 1,
          published_revision: 1,
          updated_at: '2026-11-15T00:00:00Z',
          document: sampleDoc,
        },
      ],
      active_model_id: 'sample-default-v1',
      workspace: { document: sampleDoc, token: 'sample-readonly', revision: 1 },
      can_edit: false,
    });
  }

  // Connectors (honest read-only sample state — no live tokens or fabricated active writes)
  if (path === '/v1/connectors') {
    return jsonResponse({
      connectors: [
        {
          id: 'marketo_mcp_sample',
          name: 'Adobe Marketo MCP (sample)',
          kind: 'MARKETING_AUTOMATION',
          transport: 'mcp',
          status: 'DRY_RUN',
          role: 'audience_delivery',
          mcp: {
            configured: false,
            published: true,
            header_names: [],
          },
        },
        {
          id: 'crm_readonly_sample',
          name: 'CRM Opportunity Feed (sample)',
          kind: 'CRM',
          transport: 'snapshot',
          status: 'SAMPLE_SNAPSHOT',
          role: 'revenue_context',
        },
      ],
    });
  }
  if (path === '/v1/connections/google-ads') {
    return jsonResponse({
      connection: {
        configured: false,
        status: 'not_connected',
        customer_id: null,
        manager_customer_id: null,
        audience: null,
        verified_at: null,
        writes_enabled: false,
      },
    });
  }
  if (path === '/v1/connections/linkedin-ads') {
    return jsonResponse({
      connection: {
        configured: false,
        status: 'not_connected',
        customer_id: null,
        audience: null,
        verified_at: null,
        can_refresh: false,
        writes_enabled: false,
      },
    });
  }

  // Playbooks, Custom Playbooks, Audience Playbook Preview/Config/Runs, Marketo catalog & Skills
  if (path === '/v1/playbooks') {
    return jsonResponse(DEMO_MANAGED_PLAYBOOKS);
  }
  if (path === '/v1/custom-playbooks') {
    return jsonResponse(buildDemoCustomPlaybooks());
  }
  const customMatchesRoute = path.match(/^\/v1\/custom-playbooks\/([^/]+)\/matches$/);
  if (customMatchesRoute) {
    const id = decodeURIComponent(customMatchesRoute[1]);
    const found = buildDemoCustomPlaybooks().find((p) => p.id === id);
    return jsonResponse({ matched_units: found?.matched_units || [] });
  }

  if (path === '/v1/audience-playbook/config') {
    const unitKey = url.searchParams.get('demand_unit_key') || '';
    const playCode = url.searchParams.get('play_code') || '*';
    const cfg = buildDemoAudiencePlaybookConfig(unitKey, playCode);
    return cfg ? jsonResponse(cfg) : jsonResponse({ error: 'Demand unit not found' }, 404);
  }
  if (path === '/v1/audience-playbook/preview') {
    const unitKey = url.searchParams.get('demand_unit_key') || '';
    const listId = url.searchParams.get('marketo_list_id');
    const playCode = url.searchParams.get('play_code') || '*';
    const preview = buildDemoAudiencePlaybookPreview(unitKey, listId, playCode);
    return preview ? jsonResponse(preview) : jsonResponse({ error: 'Demand unit not found' }, 404);
  }
  if (path === '/v1/audience-playbook/runs') {
    return jsonResponse({ runs: [] });
  }
  if (path === '/v1/playbook-skills') {
    return jsonResponse(buildDemoPlaybookSkills());
  }
  if (path === '/v1/marketo/static-lists') {
    return jsonResponse({
      lists: [
        { id: 4102, name: 'DM Sample · Educational Nurture Static List' },
        { id: 4108, name: 'DM Sample · Executive Briefing Assist List' },
      ],
    });
  }
  if (path === '/v1/marketo/playbook-assets') {
    return jsonResponse({
      counts: { programs: 2, smart_campaigns: 2, smart_lists: 2 },
      programs: [
        {
          id: 9001,
          name: 'Sample Educational Nurture Program',
          type: 'Engagement',
          status: 'Sample preview',
          folder: 'Dual Motion Sample',
        },
        {
          id: 9002,
          name: 'Sample Executive Technical Briefing',
          type: 'Default',
          status: 'Sample preview',
          folder: 'Dual Motion Sample',
        },
      ],
      smart_campaigns: [
        {
          id: 9101,
          name: 'Sample · Added to Educational Nurture List',
          is_active: false,
          status: 'Dry run',
          smart_list_id: 9201,
        },
        {
          id: 9102,
          name: 'Sample · Consent & Opt-out Guard',
          is_active: false,
          status: 'Dry run',
          smart_list_id: 9202,
        },
      ],
      smart_lists: [
        { id: 9201, name: 'Sample · Eligible Consented Contacts', folder: 'Dual Motion Sample' },
        { id: 9202, name: 'Sample · Marketing Opt-out Exclusions', folder: 'Dual Motion Sample' },
      ],
    });
  }

  // Playbook Lift (verbatim offline CausalML 0.18.0 simulation) & Marketo email pilots rehearsal
  if (path === '/v1/playbook-lift/pilots') {
    return jsonResponse(buildDemoPlaybookLiftPilots());
  }
  if (path === '/v1/playbook-lift') {
    const account = url.searchParams.get('account');
    return jsonResponse(buildDemoPlaybookLift(account));
  }

  // Company Intelligence & News & Ad Creatives
  if (path === '/v1/company-intelligence') {
    return jsonResponse(buildDemoIntelligencePortfolio());
  }
  if (path === '/v1/company-intelligence/news') {
    return jsonResponse(buildDemoIntelligenceNews(url.searchParams));
  }
  const intelDetailMatch = path.match(/^\/v1\/company-intelligence\/accounts\/([^/]+)$/);
  if (intelDetailMatch) {
    const domain = decodeURIComponent(intelDetailMatch[1]);
    const detail = buildDemoIntelligenceDetail(domain);
    return detail ? jsonResponse(detail) : jsonResponse({ error: 'Account research not found' }, 404);
  }
  if (path === '/v1/ad-intelligence/competitors') return jsonResponse(sampleGallery(url.searchParams));
  if (path === '/v1/ad-intelligence') {
    const domain = url.searchParams.get('domain') || '';
    return jsonResponse({
      domain,
      ...sampleGallery(url.searchParams),
      counts: { linkedin: 1, meta: 1 },
      creative_research: { configured: false, manual_only: true, batch_limit: 6 },
      changes: [],
      collections: [],
      connections: {
        linkedin: { token_saved: false, live_api_verified: false, last_verified_at: null, error: null, direct_refresh: false },
        meta: { token_saved: false, live_api_verified: false, last_verified_at: null, error: null, direct_refresh: false },
      },
      coverage: { linkedin: 'Illustrative ads only', meta: 'Illustrative ads only' },
      can_edit: false,
      next_offset: null,
    });
  }
  if (path === '/v1/ad-intelligence/overview') {
    return jsonResponse({
      brands: [],
      ads: [],
      total: 0,
      matching_records: 0,
      matching_brands: 0,
      next_offset: null,
      summary: {
        researched_accounts: 12,
        brands_with_images: 0,
        collected_ads: 0,
        ads_with_images: 0,
        visual_groups: 0,
      },
    });
  }

  // Decision Operations, Automation Status, Funnel Metrics, Rules
  if (path === '/v1/operator/recommendations') {
    const rows=buildDemoDecisionRecommendations().recommendations;
    const offset=Number(url.searchParams.get('offset')||0);
    const limit=Number(url.searchParams.get('limit')||20);
    const recommendations=rows.slice(offset,offset+limit);
    return jsonResponse({success:true,total:rows.length,count:recommendations.length,recommendations});
  }
  if (path === '/v1/operator/status') {
    return jsonResponse({
      enabled: false,
      installed: false,
      runs: [],
    });
  }
  if (path === '/v1/automation/status') {
    return jsonResponse({
      success: true,
      automation: {
        enabled: false,
        running: false,
        cadence_seconds: 300,
        cycles_completed: 0,
        units_evaluated: SAMPLE_UNITS.length,
        decisions_applied: SAMPLE_UNITS.length,
        changes_applied: 0,
        failed_units: 0,
        recent_decisions: SAMPLE_UNITS.slice(0,48).map((u,i)=>({
          account_domain:u.domain,demand_unit_key:u.key,need_key:u.needKey,stage:u.stage,routing_state:u.routingState,changed:i%3===0,recorded_at:u.lastScoredAt,
        })),
      },
      decision_engine: {
        configured: false,
        provider: 'sample_offline',
        model: 'sample-policy-v1',
        architecture: 'read_only_sample',
      },
      execution_policy: {
        score_formula: 'fit × 0.35 + intent × 0.40 + coverage × 0.25',
        coverage_zero_block: true,
        tenant_scoped: true,
        strict_jev: true,
        integration_mode: 'dry_run',
      },
    });
  }
  if (path === '/v1/automation/api-decisions') {
    return jsonResponse({
      enabled: false,
      revision: 1,
      can_edit: false,
      note: 'Read-only sample workspace — API decision toggles are disabled.',
    });
  }
  if (path === '/v1/funnel-metrics') {
    const counts: Record<string, number> = {};
    for (const u of SAMPLE_UNITS) {
      counts[u.stage] = (counts[u.stage] || 0) + 1;
    }
    return jsonResponse({ stages: counts, total: SAMPLE_UNITS.length });
  }
  if (path === '/v1/rules') {
    return jsonResponse({ rules: [] });
  }
  if (path === '/v1/imports') {
    return jsonResponse({ imports: [] });
  }
  if(path==='/v1/playbook-strategies' && url.searchParams.get('job')==='sample-paid'){
    return jsonResponse({job:{id:'sample-paid',status:'awaiting_review',ad_plan:{
      mode:'revise',name:'High-fit multi-threaded surge (sample)',channels:['linkedin_audience','google_audience','meta_audience'],
      lane:'SALES_LANE',min_fit:80,min_intent:70,noul_threshold:0.7,noul_operator:'>=',qualifying:3,excluded:202,
      transitions:{added:0,dropped:1,retained:3},blocker_counts:[{reason:'Outside lane or missing progress evidence',count:201},{reason:'Below proposed fit threshold',count:1}]
    }}});
  }
  if (path === '/v1/operations/traces') {
    const allowed=['dm_operation_context','dm_strategy_preview','dm_operation_submit'];
    const start=Date.parse(sampleCases[0].created_at)-60000;
    const paid={id:'sample-paid',status:'awaiting_review',skill_id:'sample-paid-skill',skill:'Paid audience',revision:1,
      source:'cpb-sample-sales-surge',playbook:'High-fit multi-threaded surge (sample)',workflow:'playbook-authoring',
      mode:'revise',platforms:['LinkedIn','Google Ads','Meta'],allowed,
      created_at:new Date(start).toISOString(),updated_at:new Date(start+2400).toISOString(),
      steps:allowed.map((tool,i)=>({tool,actor:'primary',status:'completed',sequence:i+1,
        inputs:i===1?{min_fit:80,min_intent:70}:{mode:'revise',provider_writes:false},
        outputs:i===1?{qualifying:3,excluded:202,dropped:1,retained:3,added:0}:{success:true,changes_applied:false},
        created_at:new Date(start+800*i).toISOString(),completed_at:new Date(start+800*i+700).toISOString()}))};
    return jsonResponse({runs:[paid,...sampleCases.map(job=>{
      const steps=(sampleCaseDetail(job.id)?.steps||[]).map((s,i)=>({
        tool:s.tool,sequence:s.sequence,actor:s.actor,status:s.status,
        created_at:new Date(Date.parse(job.created_at)+i*800).toISOString(),
        completed_at:new Date(Date.parse(job.created_at)+i*800+600).toISOString(),
        inputs:s.tool==='dm_strategy_preview'?{template:'CONTENT_NURTURE',min_fit:75,min_intent:70}:{workflow:job.workflow},
        outputs:s.tool==='dm_strategy_preview'?{qualifying:100,excluded:105,published:false}:{success:s.status==='completed'},
        failure:s.status==='failed'?job.last_error:undefined
      }));
      return {...job,steps,allowed:steps.map(s=>s.tool),skill:job.workflow,revision:1,failure:job.last_error,
        ...(job.workflow==='playbook-authoring'?{playbook:job.target,template:'CONTENT_NURTURE',skill_id:'sample-enterprise',skill:'Enterprise nurture',revision:3,allowed:['dm_operation_context','dm_strategy_preview','dm_operation_submit']}:{})};
    })]});
  }
  if (path === '/v1/operations/skills') {
    return jsonResponse({ can_edit:false, skills:[
      {id:'sample-enterprise',workflow:'playbook-authoring',name:'Enterprise nurture',revision:3,status:'published',
       description:'For high-fit accounts showing sustained interest.',
       instructions:'Choose content nurture. Require at least 75 fit and 70 intent. Explain which accounts fall below each threshold. Never bypass consent or coverage checks.'},
      {id:'sample-paid-skill',workflow:'playbook-authoring',name:'Paid audience',revision:1,status:'published',description:'Plan audiences across ad platforms.',instructions:'Compare fit and intent thresholds and explain exclusions. Preserve source criteria in reviews.'},
      {id:'sample-event',workflow:'playbook-authoring',name:'Webinar follow-up',revision:2,status:'published',
       description:'For teams following up after a webinar.',
       instructions:'Use event follow-up with at least 70 fit and 60 intent. Review the audience against the event roster before sending.'},
      {id:'sample-return',workflow:'playbook-authoring',name:'Reactivation',revision:1,status:'draft',
       description:'For dormant accounts showing renewed interest.',
       instructions:'Compare recent intent with historical interest. Flag missing coverage for review.'}
    ] });
  }
  if (path.startsWith('/v1/operations/jobs/')) {
    const detail = sampleCaseDetail(path.split('/').pop() || '');
    return detail ? jsonResponse(detail) : jsonResponse({error:'Sample case unavailable'},404);
  }
  if (path === '/v1/operations/status') {
    return jsonResponse({
      workflow_skills: {'playbook-authoring':{tools:['dm_operation_context','dm_strategy_preview','dm_operation_submit']}},
      policy: { enabled: false, workflows: [], revision: 0 },
      instructions: {},
      targets: {},
      automatic_workflows: [],
      workflows: [],
      jobs: sampleCases,
      enabled: false,
      configured: false,
      installed: false,
      worker_healthy: false,
      research_configured: false,
      api_enabled: false,
      state: 'paused',
    });
  }
  if (path === '/v1/segments/configuration') {
    return jsonResponse({
      revision: 1,
      can_edit: false,
      updated_at: '2026-11-15T00:00:00Z',
      settings: {
        minimum_probability: 0.65,
        activity_window_days: 90,
        definitions: [
          {
            id: 'enterprise_cloud_ops',
            name: 'Enterprise Cloud & Infrastructure',
            basis: 'both',
            description: 'High-scale engineering teams evaluating observability and telemetry.',
            enabled: true,
          },
          {
            id: 'regulated_operations',
            name: 'Regulated Operations & Bio/Health',
            basis: 'description',
            description: 'Life sciences, clinical, and financial services teams with compliance gates.',
            enabled: true,
          },
        ],
      },
    });
  }
  if (path === '/v1/segments') {
    const uniqueByDomain = new Map<string, (typeof SAMPLE_UNITS)[number]>();
    for (const unit of SAMPLE_UNITS) {
      if (!uniqueByDomain.has(unit.domain)) {
        uniqueByDomain.set(unit.domain, unit);
      }
    }
    const rows = Array.from(uniqueByDomain.values()).map((spec) => ({
      domain: spec.domain,
      name: spec.name,
      industry: spec.industry,
      headcount: spec.headcount,
      need_count: SAMPLE_UNITS.filter((u) => u.domain === spec.domain).length,
      highest_score: spec.composite,
      bucket: spec.routingState === 'SALES_LANE' ? 'high' : spec.routingState === 'MARKETING_LANE' ? 'mid' : 'hold',
      segment_status: 'complete',
      segments: [
        {
          segment_id:
            spec.industry.includes('Cloud') || spec.industry.includes('Cyber')
              ? 'enterprise_cloud_ops'
              : 'regulated_operations',
          probability: 0.84,
        },
      ],
    }));
    return jsonResponse({
      accounts: rows,
      total: rows.length,
      next_after_key: null,
      buckets: [
        { bucket: 'high', accounts: rows.filter((r) => r.bucket === 'high').length },
        { bucket: 'mid', accounts: rows.filter((r) => r.bucket === 'mid').length },
        { bucket: 'hold', accounts: rows.filter((r) => r.bucket === 'hold').length },
      ],
      segments: [
        { segment_id: 'enterprise_cloud_ops', accounts: rows.filter((r) => r.segments[0].segment_id === 'enterprise_cloud_ops').length },
        { segment_id: 'regulated_operations', accounts: rows.filter((r) => r.segments[0].segment_id === 'regulated_operations').length },
      ],
      definitions: [
        { id: 'enterprise_cloud_ops', name: 'Enterprise Cloud & Infrastructure', basis: 'both', description: 'Sample segment.', enabled: true },
        { id: 'regulated_operations', name: 'Regulated Operations & Bio/Health', basis: 'description', description: 'Sample segment.', enabled: true },
      ],
      bucket_labels: { high: 'Sales lane', mid: 'Marketing lane', hold: 'Held' },
    });
  }
  if (path === '/v1/segments/sources') {
    return jsonResponse({
      api_enabled: false,
      marketo: {
        mcp_verified: false,
        native_adapter_configured: false,
        last_activity_sync: null,
        catalog: { status: 'sample', stored_assets: 12 },
      },
    });
  }
  if (path === '/v1/segments/assets') {
    const labels=['Lead routing','Platform consolidation','Access governance','Revenue analytics'];
    const assets=Array.from({length:48},(_,i)=>{
      const platform=['marketo','linkedin_ads','google_ads','meta_ads'][i%4], n=Math.floor(i/4)%4;
      const name=labels[n]+' · '+['Awareness','Evaluation','Follow-up'][Math.floor(i/16)];
      return {cursor:String(i),platform,asset_type:platform==='marketo'?'program':'campaign',external_id:'sample-'+i,name,description:'Sample '+name,observed_at:new Date(Date.now()-i*3600000).toISOString(),status:'sample',classification:{labels:[{id:'tag-'+n,name:labels[n],probability:.9}]}};
    }).filter(a=>(!url.searchParams.get('platform')||a.platform===url.searchParams.get('platform'))&&a.name.toLowerCase().includes((url.searchParams.get('q')||'').toLowerCase()));
    return jsonResponse({assets,total:assets.length,next_after_key:null,labels:Object.fromEntries(labels.map((l,i)=>['tag-'+i,l]))});
  }
  if (path === '/v1/segments/accounts') {
    return jsonResponse({ accounts: [], assets: [], total: 0 });
  }
  if (path === '/v1/simulator/snapshot' || path === '/v1/simulator/synthetic') {
    const platforms=['linkedin','google','meta'];
    const timeline=platforms.flatMap((platform,j)=>Array.from({length:90},(_,i)=>{
      const date=new Date(Date.now()-(90-i)*86400000).toISOString().slice(0,10);
      const n=12+(i*7+j*13)%25;
      return {platform,date,spend:n*28,impressions:n*650,clicks:n*6,inquiries:n,mqls:Math.floor(n*.6),tals:Math.floor(n*.34),tqls:Math.floor(n*.19),closed_won:i%4===j?1:0,outcome_rows:1};
    }));
    const dates={date_start:timeline[0].date,date_end:timeline[89].date};
    return jsonResponse({schema_version:1,mode:'historical_replay',dataset_kind:'synthetic',generated_at:new Date().toISOString(),limitations:['Read-only fictional workspace'],
      ads:{...dates,source:'Sample campaigns',rows:270,campaigns:36,outcome_rows:270,outcome_rows_without_spend:0,platforms:platforms.map(name=>({name,rows:90})),timeline},
      marketo:{...dates,source:'Sample nurture',rows:9300,campaigns:12,activity_types:[],funnel:{sent_leads:3800,delivered_after_send:3710,opened_after_delivery:1250,clicked_after_delivery:430,form_leads:110},bot_flags:{present:9300,true:27},timeline:timeline.slice(0,90).map(r=>({time:r.date,total:r.clicks,activities:{click:r.clicks}}))}});

  }

  // Minimal honest empty response for any other unsupported sample GET route
  return jsonResponse({});
}

/**
 * Shared fetch wrapper for Dual Motion API requests.
 * - On normal non-demo URLs: delegates 100% directly to native fetch().
 * - On explicit ?demo=1 URLs (when allowed): serves read-only sample fixtures
 *   for relative /v1/* endpoints and blocks all write mutations locally.
 */
export async function workspaceFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (!isDemoMode()) {
    return fetch(input, init);
  }

  const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const resolved = new URL(rawUrl, window.location.origin);

  if (!resolved.pathname.startsWith('/v1/')) {
    return fetch(input, init);
  }

  const method = init?.method || (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') || 'GET';
  return handleDemoRequest(resolved, method);
}
