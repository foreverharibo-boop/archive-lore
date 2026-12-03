// Archive Lore © 2026 foreverharibo-boop — AGPL-3.0-only
// Read existing Simulation Manager signals; never modify its modules or history.
const TAGS = {
    simulation_directive: ['initial', 'This is a STANDALONE SIMULATION requested by the user.'],
    simulation_continue_directive: ['continue', 'This is a CONTINUATION of a previous simulation response'],
    simulation_talk_directive: ['rp', 'The user is now playing inside this simulation, turn by turn.'],
};
const HARIBO_RP = 'The simulation scene and its conversation below are the active timeline. The main chat is background only; do not resume its current scene.';
const value = prompt => typeof prompt?.value === 'string' ? prompt.value : '';

function splitDirective(text) {
    if (typeof text !== 'string') return null;
    const source = text.trimStart();
    const tag = source.match(/^<(simulation_directive|simulation_continue_directive|simulation_talk_directive) priority="critical">/);
    if (tag) {
        const end = source.indexOf(`</${tag[1]}>`, tag[0].length);
        if (end < 0 || !source.slice(tag[0].length, end).includes(TAGS[tag[1]][1])) return null;
        return {kind:TAGS[tag[1]][0],body:source.slice(end + tag[1].length + 3).trim()};
    }
    if (source.startsWith('Continue this independent roleplay scene as ') && source.includes(HARIBO_RP)) {
        const end = source.indexOf('\n\n<original_request>');
        // In extensionPrompts the directive and body are separate.
        if (end >= 0) return {kind:'rp',body:source.slice(end).trim()};
        if (source.endsWith('No OOC commentary, recap, headings or user-turn repetition.')) return {kind:'rp',body:''};
    }
    return null;
}

export function detectSimulationRequest({type,options={},prompts={},chat=[]} = {}) {
    if (type !== 'quiet') return null;
    let request = splitDirective(value(prompts.sim_manager_directive));
    if (request) {
        const ghost = chat.at(-1);
        const body = value(prompts.sim_manager_ooc) || (ghost?.is_user && ghost.extra?.sim_manager_ghost === true ? ghost.mes : '');
        if (typeof body !== 'string' || !body.trim()) return null;
        return {...request,body:body.trim(),position:value(prompts.sim_manager_ooc)?'depth':'temporary'};
    }
    if (options.quietToLoud !== true) return null;
    request = splitDirective(options.quiet_prompt);
    if (!request?.body) return null;
    // Haribo appends the exact active output-language instruction to quietPrompt.
    const language = value(prompts.sim_manager_output_language);
    if (language && request.body.endsWith('\n\n'+language)) request.body=request.body.slice(0,-language.length).trimEnd();
    return request.body ? {...request,position:'bottom'} : null;
}

function block(body, tag) {
    const opening = new RegExp(`<${tag}(?:\\s[^>]*)?>\\n`).exec(body);
    if (!opening) return '';
    const start = opening.index + opening[0].length;
    const end = body.lastIndexOf(`\n</${tag}>`);
    return end >= start ? body.slice(start,end) : '';
}

export function simulationSearchContext(request, sim, {userName='User',characterName='Character'} = {}) {
    if (!request) return null;
    const message = (mes,is_user) => ({mes,name:is_user?userName:characterName,is_user,is_system:false});
    if (request.kind === 'initial') return {version:1,kind:'initial',messages:[message(request.body,true)]};
    const scene = block(request.body,request.body.includes('<scene_so_far>')?'scene_so_far':'response_so_far').trimEnd();
    if (!scene || !sim || !Array.isArray(sim.responses)) throw Error('시뮬의 직전 답변을 확인하지 못했어. 시뮬 창을 다시 열고 전송해 줘.');
    const index = Number(sim.currentIndex ?? 0);
    const parts = [sim.responses[index],...(sim.continuations?.[String(index)] || [])];
    // A regenerated continuation omits its last old reply. Match the actual
    // request suffix against stored parts instead of splitting prose paragraphs.
    const last = parts.slice(-2).reverse().find(part=>typeof part==='string' && part.trim() && scene.endsWith(part.trimEnd()));
    if (!last) throw Error('시뮬 요청과 직전 답변이 일치하지 않아 기억 검색을 멈췄어. 다시 전송해 줘.');
    const turn = request.kind === 'rp'
        ? block(request.body,request.body.includes('<latest_user_turn')?'latest_user_turn':'user_turn')
        : block(request.body,'continuation_direction');
    if (request.kind === 'rp' && !turn.trim()) throw Error('시뮬 RP의 이번 입력을 확인하지 못했어.');
    return {version:1,kind:request.kind==='rp'?'rp':turn.trim()?'ooc':'continue',
        messages:[message(last,false),...(turn.trim()?[message(turn,true)]:[])]};
}

export function validateSimulationContext(context) {
    if (context?.version !== 1 || !['initial','continue','ooc','rp'].includes(context.kind)) throw Error('시뮬 검색 문맥 형식을 확인해 줘.');
    const roles = {initial:[true],continue:[false],ooc:[false,true],rp:[false,true]}[context.kind];
    if (!Array.isArray(context.messages) || context.messages.length !== roles.length
        || context.messages.some((m,i)=>typeof m?.mes!=='string' || !m.mes.trim() || m.is_user!==roles[i] || m.is_system===true))
        throw Error('시뮬 검색은 이번 요청 또는 직전 답변과 이번 입력만 사용할 수 있어.');
    return context.messages.map(m=>({mes:m.mes,is_user:m.is_user,is_system:false,name:typeof m.name==='string'?m.name:''}));
}

export async function readActiveSimulation({document=globalThis.document,location=globalThis.location,load=url=>import(url)} = {}) {
    // Only reuse modules from an already-loaded, recognized extension. No
    // guessed fetches, imports of disabled extensions, writes or UI dependence.
    for (const script of document?.querySelectorAll('script[type="module"][src]') || []) {
        const url = new URL(script.src,location.href);
        if (url.origin!==location.origin || !/\/scripts\/extensions\/(?:third-party\/)?SillyTavern-SimulationManager(?:-Haribo)?\/index\.js$/i.test(url.pathname)) continue;
        const {S} = await load(new URL('./state.js',url).href);
        if (!S?.simGenerating || S.simAborted || !S.currentSimId) continue;
        if (S.tempSim?.id===S.currentSimId) return S.tempSim;
        const store = await load(new URL('./store.js',url).href);
        const sim = store.getSimulations?.().find(s=>s.id===S.currentSimId);
        if (sim) return sim;
    }
    return null;
}

// The event supplies quiet_prompt before interceptors/WI scanning. Capture only
// this generation, and consume once; normal requests never inherit old signals.
export function createSimulationCapture() {
    let pending=null;
    return {
        capture(input) { pending=input.dryRun?null:detectSimulationRequest(input); },
        take(type) { const request=pending;pending=null;return type==='quiet'?request:null; },
        clear() { pending=null; },
    };
}

export const SIMULATION_SEARCH_RULE = '\nSIMULATION RECALL: The supplied dialogue is a hypothetical simulation request or its latest turn, not new canonical history. Use it only to find relevant established memories. Do not treat simulated events as facts that occurred in the main story.\n';
