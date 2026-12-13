/* =====================================================================
   API #1 — GitHub REST API
   Loads repository data for the projects section and renders each
   project as a "deployed service" card. Every request is written to
   the site's build log (window.SiteBuild) so you can watch it happen.
   ===================================================================== */

const GITHUB_CONFIG = {

    // ── username ──────────────────────────────────
    username: 'ShinyDiamond011',

    projects: [
        {
            repo: 'Last_Shot',

            // --- Optional overrides (leave null to use GitHub data) ---
            customTitle:       'Last Shot',
            customDescription: 'A terminal-based survival game built around the queue data structure, where players defend against incoming enemies using a cannon with various ammunition types. The gameplay highlights strategic sequencing, quick decision-making, and efficient resource use.',
            customImage:       'images/lastshot.png',
            customType:        'Game Development',
            customStatus:      'Terminal-Based',
            customTech:        ['Java', 'Maven', 'IntelliJ'],
        },
        {
            repo: 'SciBrain',

            customTitle:       'SciBrain',
            customDescription: 'Developed with a research team of Grade 12 STEM students from Our Lady Of Lourdes College Foundation and my partner, Emilyn Tagaan — a web platform that generates comprehensive science reviewers from user-provided learning materials, with annotation tools and auto-generated quizzes.',
            customImage:       'images/scibrain.png',
            customType:        'Web Platform',
            customStatus:      null,
            customTech:        ['HTML', 'CSS', 'JavaScript', 'NodeJs', 'SQLite'],
        },
        {
            repo: 'Alamatiko',

            customTitle:       'Alamatiko',
            customDescription: 'A mobile application showcasing Filipino cultural collections of Alamat (legends) and Epiko (epics) for cultural preservation and education. Features interactive storytelling and rich multimedia content.',
            customImage:       'images/alamatiko.png',
            customType:        'Mobile App',
            customStatus:      null,
            customTech:        ['Android Studio', 'Java', 'Firebase', 'XML'],
        },
        {
            repo: 'N.O.R.T.E',
            customTitle:       null,
            customDescription: null,
            customImage:       'images/norte.png',
            customType:        'Terminal-Based Game',
            customStatus:      null,
            customTech:        ['Java', 'Maven', 'IntelliJ'],
        },
        {
            repo: 'PrintLn-Print-To-Bee-Information-System-',
            customTitle:       'PrintLn (Print To Bee Information System)',
            customDescription: null,
            customImage:       'images/print.png',
            customType:        'Information System',
            customStatus:      null,
            customTech:        ['Java', 'MySQL', 'Visual Studio Code'],
        },
    ],
    token: null,
};


/* ============================================================
   CORE FETCHING LOGIC — no need to edit below this line
   ============================================================ */

const ghLog = (level, msg) => {
    if (window.SiteBuild) window.SiteBuild.log('projects', level, msg);
};

const ghEscape = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Fetch a single repo's data from the GitHub API.
 */
async function fetchRepo(username, repoName) {
    const headers = { 'Accept': 'application/vnd.github.v3+json' };
    if (GITHUB_CONFIG.token) {
        headers['Authorization'] = `token ${GITHUB_CONFIG.token}`;
    }

    const t0 = performance.now();
    try {
        const res = await fetch(`https://api.github.com/repos/${username}/${repoName}`, { headers });
        const ms  = Math.round(performance.now() - t0);

        if (!res.ok) {
            // Repo not found or rate limited — return null so we skip gracefully
            ghLog('warn', `GET /repos/${repoName} → ${res.status} (${ms}ms)`);
            console.warn(`[GitHub API] Could not fetch repo "${repoName}": ${res.status} ${res.statusText}`);
            return null;
        }
        ghLog('info', `GET /repos/${repoName} → ${res.status} (${ms}ms)`);
        return res.json();
    } catch (err) {
        ghLog('err', `GET /repos/${repoName} → network error`);
        return null;
    }
}


function mergeProjectData(githubData, config, index) {
    // Use overrides first, fall back to GitHub API fields
    const title       = config.customTitle       || (githubData ? githubData.name        : config.repo);
    const description = config.customDescription || (githubData ? githubData.description : null) || 'No description available.';
    const image       = config.customImage       || null;
    const type        = config.customType        || (githubData ? githubData.language    : null) || 'Project';
    const status      = config.customStatus      || null;
    const githubUrl   = githubData ? githubData.html_url : `https://github.com/${GITHUB_CONFIG.username}/${config.repo}`;
    const stars       = githubData ? githubData.stargazers_count : null;
    const forks       = githubData ? githubData.forks_count      : null;
    const language    = githubData ? githubData.language         : null;
    const shortRepo   = config.repo.replace(/-.*$/, '') || config.repo;

    // Tech tags: use override if provided, else derive from GitHub topics + language
    let tech = config.customTech || null;
    if (!tech && githubData) {
        tech = githubData.topics && githubData.topics.length > 0
            ? githubData.topics
            : (githubData.language ? [githubData.language] : []);
    }
    if (!tech) tech = [];

    return {
        title, description, image, type, status, githubUrl, tech,
        stars, forks, language, shortRepo, live: !!githubData,
        number: String(index + 1).padStart(2, '0'),
    };
}

/**
 * SVG icons reused in cards.
 */
const SVG = {
    arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17L17 7M7 7h10v10"/></svg>`,
    star:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    fork:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 01-9 9"/></svg>`,
};

function renderTechTags(tech) {
    return tech.map((t) => `<span>${ghEscape(t)}</span>`).join('');
}

function renderStats(p) {
    if (p.stars == null) return '';
    const lang = p.language ? `<span>${ghEscape(p.language)}</span>` : '';
    return `<span class="svc-stats" title="Live from GitHub">${lang}<span>${SVG.star}${p.stars}</span><span>${SVG.fork}${p.forks}</span></span>`;
}

function renderMedia(p) {
    const img = p.image
        ? `<img src="${ghEscape(p.image)}" alt="${ghEscape(p.title)} screenshot" loading="lazy">`
        : `<div class="img-placeholder">no preview</div>`;
    return `<div class="svc-media">${img}<span class="svc-num">${p.number}</span></div>`;
}

function renderBar(p, repo) {
    return `
        <div class="svc-bar">
            <span class="svc-status"><i></i>${p.live ? 'live' : 'deployed'}</span>
            <span class="svc-repo">${ghEscape(GITHUB_CONFIG.username)}/<b>${ghEscape(p.shortRepo || repo)}</b></span>
            ${renderStats(p)}
        </div>`;
}

function renderContent(p, linkLabel) {
    const statusPart = p.status ? `<span class="svc-flag">${ghEscape(p.status)}</span>` : '';
    return `
        <div class="svc-content">
            <div class="svc-tags"><span class="svc-type">${ghEscape(p.type)}</span>${statusPart}</div>
            <h3>${ghEscape(p.title)}</h3>
            <p>${ghEscape(p.description)}</p>
            <div class="svc-foot">
                <div class="tech-tags">${renderTechTags(p.tech)}</div>
                <a href="${ghEscape(p.githubUrl)}" target="_blank" rel="noopener noreferrer" class="svc-link">${linkLabel} ${SVG.arrow}</a>
            </div>
        </div>`;
}

/**
 * Featured (first) project — wide horizontal card.
 */
function buildFeaturedCard(p, repo) {
    return `
        <article class="svc svc-featured b github-loaded" data-repo="${ghEscape(repo)}" data-tag="<service ${ghEscape(p.shortRepo)}>">
            ${renderBar(p, repo)}
            <div class="svc-body">
                ${renderMedia(p)}
                ${renderContent(p, 'View source')}
            </div>
        </article>`;
}

/**
 * Regular project card.
 */
function buildCard(p, repo) {
    return `
        <article class="svc b github-loaded" data-repo="${ghEscape(repo)}" data-tag="<service ${ghEscape(p.shortRepo)}>">
            ${renderBar(p, repo)}
            ${renderMedia(p)}
            ${renderContent(p, 'Source')}
        </article>`;
}

/**
 * Show a small status pill below the section header.
 */
function showApiStatus(type) {
    const existing = document.querySelector('.github-api-status');
    if (existing) existing.remove();

    const header = document.querySelector('#projects .sec-head');
    if (!header) return;

    const badge = document.createElement('div');
    if (type === 'loading') {
        badge.className = 'github-api-status github-api-loading';
        badge.innerHTML = `<span class="github-spinner"></span><span>fetching repositories from api.github.com…</span>`;
    } else if (type === 'error') {
        badge.className = 'github-api-status github-api-error';
        badge.innerHTML = `<span>⚠ GitHub API unreachable — serving cached projects.</span>
                           <button type="button" onclick="this.parentElement.remove()" aria-label="Dismiss">✕</button>`;
        setTimeout(() => badge.remove(), 6000);
    } else {
        return;
    }
    header.after(badge);
}

/**
 * Main entry point — fetches all configured repos and rebuilds
 * the project cards. Falls back to the static HTML on any error.
 */
async function initGitHubProjects() {
    const bento = document.getElementById('projectsBento') || document.querySelector('.projects-bento');
    if (!bento) {
        console.warn('[GitHub API] .projects-bento container not found.');
        return;
    }
    if (!GITHUB_CONFIG.projects || GITHUB_CONFIG.projects.length === 0) {
        console.warn('[GitHub API] No projects configured in GITHUB_CONFIG.projects.');
        return;
    }

    showApiStatus('loading');
    ghLog('info', `connecting to api.github.com (${GITHUB_CONFIG.projects.length} repos)`);

    try {
        const results = await Promise.all(
            GITHUB_CONFIG.projects.map((p) => fetchRepo(GITHUB_CONFIG.username, p.repo))
        );

        // If every request failed, keep the static cards that are already on the page
        if (results.every((r) => r === null)) throw new Error('All GitHub requests failed');

        const merged = GITHUB_CONFIG.projects.map((config, i) => mergeProjectData(results[i], config, i));

        let html = buildFeaturedCard(merged[0], GITHUB_CONFIG.projects[0].repo);
        if (merged.length > 1) {
            html += `<div class="projects-row">`;
            for (let i = 1; i < merged.length; i++) {
                html += buildCard(merged[i], GITHUB_CONFIG.projects[i].repo);
            }
            html += `</div>`;
        }

        bento.innerHTML = html;
        showApiStatus('done');
        document.querySelector('.github-api-status')?.remove();

        ghLog('ok', `✓ synced ${merged.filter((m) => m.live).length}/${merged.length} repositories`);
        if (window.SiteBuild) window.SiteBuild.hydrate(bento);
        else bento.querySelectorAll('.b').forEach((el) => el.classList.add('is-built'));

        console.log(
            `%c[GitHub API] ✓ Loaded ${merged.length} project(s) for ${GITHUB_CONFIG.username}`,
            'color: #3ee6a0; font-weight: bold;'
        );
    } catch (err) {
        console.error('[GitHub API] Failed to load projects:', err);
        ghLog('warn', 'GitHub API unavailable — serving cached projects');
        showApiStatus('error');
    }
}

// Kick off after DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGitHubProjects);
} else {
    initGitHubProjects();
}
