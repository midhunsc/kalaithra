
(() => {
  "use strict";

  const CONFIG = window.KALAITHRA_CONFIG || {};

  const API_URL = String(CONFIG.API_URL || "").trim();
  const REFRESH_MS = Number(CONFIG.REFRESH_INTERVAL_MS) || 30000;
  const PAGE_SIZE = Number(CONFIG.INITIAL_RESULTS_COUNT) || 6;
  const PAGE_INCREMENT = Number(CONFIG.RESULTS_INCREMENT) || 6;

  const scoreboardEl = document.getElementById("scoreboard");
  const eventsEl = document.getElementById("events");
  const searchEl = document.getElementById("eventSearch");
  const noResultsEl = document.getElementById("noResults");
  const moreBtn = document.getElementById("viewMoreBtn");
  const lessBtn = document.getElementById("viewLessBtn");
  const updatedEl = document.getElementById("lastUpdated");
  const countEl = document.getElementById("resultCount");
  const connectionEl = document.getElementById("connectionMessage");

  let allPublishedEvents = [];
  let filteredEvents = [];
  let visibleCount = PAGE_SIZE;

  let lastScoreSignature = "";
  let lastEventSignature = "";

  // Apps Script API endpoint
  const endpoint = (tab) =>
    `${API_URL}?sheet=${encodeURIComponent(tab)}`;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function clean(value) {
    return String(value ?? "").trim();
  }

  function showConnection(message, isError = false) {
    connectionEl.textContent = message;
    connectionEl.classList.toggle("is-error", isError);
  }

  async function fetchSheet(tab) {
    const response = await fetch(endpoint(tab), {
      method: "GET",
      cache: "no-store",
      redirect: "follow"
    });

    if (!response.ok) {
      throw new Error(
        `${tab} sheet returned HTTP ${response.status}`
      );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error(
        `${tab} sheet did not return a list of rows`
      );
    }

    return data;
  }

  // ------------------------------
  // DEPARTMENT SCOREBOARD
  // ------------------------------

  function renderScoreboard(rows) {
    const sorted = [...rows]
      .filter(row => clean(row.Department))
      .sort((a, b) =>
        Number(b.Points || 0) - Number(a.Points || 0)
      );

    if (!sorted.length) {
      scoreboardEl.innerHTML =
        '<tr><td colspan="3" class="table-message">No department scores available.</td></tr>';
      return;
    }

    let previousPoints = null;
    let currentRank = 0;

    const html = sorted.map((row, index) => {
      const points = Number(row.Points) || 0;

      if (
        previousPoints === null ||
        points !== previousPoints
      ) {
        currentRank = index + 1;
      }

      previousPoints = points;

      const rankClass =
        currentRank <= 3 ? `rank-${currentRank}` : "";

      const medal =
        currentRank === 1 ? "✦" :
        currentRank === 2 ? "✧" :
        currentRank === 3 ? "✧" : "";

      return `
        <tr class="${currentRank <= 3 ? "top-rank" : ""}">
          <td class="rank-cell">
            <span class="rank-number ${rankClass}">
              ${currentRank}
            </span>
            <span class="rank-medal">${medal}</span>
          </td>

          <td class="department-cell">
            ${escapeHTML(row.Department)}
          </td>

          <td class="points-cell">
            ${escapeHTML(points)}
          </td>
        </tr>
      `;
    }).join("");

    scoreboardEl.innerHTML = html;
  }

  // ------------------------------
  // EVENT RESULTS
  // ------------------------------

  function eventHasPublishedStatus(event) {
    return (
      clean(event.statusflag).toLowerCase() ===
      "result published"
    );
  }

  function getWinnerRows(event) {
    const positions = [
      {
        medal: "🥇",
        place: "FIRST PRIZE",
        student: event.Firststud,
        department: event.Firstdept
      },
      {
        medal: "🥈",
        place: "SECOND PRIZE",
        student: event.Secondstud,
        department: event.Seconddept
      },
      {
        medal: "🥉",
        place: "THIRD PRIZE",
        student: event.Thirdstud,
        department: event.Thirddept
      }
    ];

    return positions.filter(winner =>
      clean(winner.student) || clean(winner.department)
    );
  }

  function renderEvents() {
    const list = filteredEvents;

    countEl.textContent =
      `${list.length} ${list.length === 1 ? "RESULT" : "RESULTS"}`;

    if (!list.length) {
      eventsEl.innerHTML = "";
      noResultsEl.hidden = false;
      moreBtn.hidden = true;
      lessBtn.hidden = true;
      return;
    }

    noResultsEl.hidden = true;

    const visible = list.slice(0, visibleCount);

    eventsEl.innerHTML = visible.map(event => {
      const winners = getWinnerRows(event);

      const winnerMarkup = winners.length
        ? winners.map(winner => `
            <div class="winner-row">
              <div class="winner-medal">
                ${winner.medal}
              </div>

              <div class="winner-info">
                <span class="winner-place">
                  ${winner.place}
                </span>

                <strong>
                  ${escapeHTML(winner.student || "Name not entered")}
                </strong>

                <small>
                  ${escapeHTML(winner.department || "")}
                </small>
              </div>
            </div>
          `).join("")
        : '<p class="no-winner-data">Winner details have not been entered.</p>';

      return `
        <article class="event-card">

          <div class="event-card-top">
            <span class="event-number">
              ITEM ${escapeHTML(event["Item no"] || "—")}
            </span>

            <span class="event-type">
              ${escapeHTML(event.EventType || "EVENT")}
            </span>
          </div>

          <h3>
            ${escapeHTML(event.Event || "Untitled event")}
          </h3>

          <div class="card-rule">
            <span></span>
          </div>

          <div class="winner-list">
            ${winnerMarkup}
          </div>

        </article>
      `;
    }).join("");

    moreBtn.hidden = visibleCount >= list.length;
    lessBtn.hidden = visibleCount <= PAGE_SIZE;
  }

  // ------------------------------
  // SEARCH
  // ------------------------------

  function applySearch() {
    const query = clean(searchEl.value).toLocaleLowerCase();

    filteredEvents = !query
      ? [...allPublishedEvents]
      : allPublishedEvents.filter(event => {

          const searchable = [
            event.Event,
            event.EventType,
            event.Firststud,
            event.Firstdept,
            event.Secondstud,
            event.Seconddept,
            event.Thirdstud,
            event.Thirddept,
            event["Item no"]
          ]
            .map(clean)
            .join(" ")
            .toLocaleLowerCase();

          return searchable.includes(query);
        });

    visibleCount = PAGE_SIZE;
    renderEvents();
  }

  // ------------------------------
  // LOAD SCOREBOARD
  // ------------------------------

  async function loadScoreboard() {
    try {
      const rows = await fetchSheet("scoreboard");

      const signature = JSON.stringify(rows);

      if (signature !== lastScoreSignature) {
        lastScoreSignature = signature;
        renderScoreboard(rows);
      }

    } catch (error) {
      console.error("Scoreboard loading error:", error);

      if (!lastScoreSignature) {
        scoreboardEl.innerHTML =
          '<tr><td colspan="3" class="table-message error-text">Unable to load scores. Please check the Apps Script connection.</td></tr>';
      }

      showConnection(
        "Could not refresh the department scoreboard. Check the Apps Script deployment.",
        true
      );
    }
  }

  // ------------------------------
  // LOAD EVENT RESULTS
  // ------------------------------

  
async function loadEvents() {
  try {
    // Fetch event data from Google Sheets
    const rows = await fetchSheet("events");

    // Filter published results and sort by publication time
    const published = rows
      .filter(eventHasPublishedStatus)
      .sort((a, b) => {
        const timeA = Date.parse(a.PublishedAt) || 0;
        const timeB = Date.parse(b.PublishedAt) || 0;

        // Latest publication timestamp first
        if (timeA !== timeB) {
          return timeB - timeA;
        }

        // Fallback: higher item number first
        return Number(b["Item no"] || 0) -
               Number(a["Item no"] || 0);
      });

    const signature = JSON.stringify(published);

    if (signature !== lastEventSignature) {
      lastEventSignature = signature;
      allPublishedEvents = published;
      applySearch();
    }

    showConnection("");

  } catch (error) {
    console.error("Event results loading error:", error);

    if (!lastEventSignature) {
      eventsEl.innerHTML =
        '<div class="loading-card error-text">Unable to load event results. Please check the Apps Script connection.</div>';
    }

    showConnection(
      "Could not refresh event results. Check the Apps Script deployment.",
      true
    );
  }
}


  // ------------------------------
  // LAST UPDATED TIME
  // ------------------------------

  function updateTime() {
    const now = new Date();

    updatedEl.textContent =
      `UPDATED ${now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      })}`;
  }

  // ------------------------------
  // BUTTON EVENTS
  // ------------------------------

  moreBtn.addEventListener("click", () => {
    visibleCount += PAGE_INCREMENT;
    renderEvents();
  });

  lessBtn.addEventListener("click", () => {
    visibleCount = PAGE_SIZE;
    renderEvents();

    document
      .getElementById("resultsTitle")
      .scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  });

  searchEl.addEventListener("input", applySearch);

  document
    .getElementById("clearSearch")
    .addEventListener("click", () => {
      searchEl.value = "";
      applySearch();
      searchEl.focus();
    });

  // ------------------------------
  // AUTOMATIC REFRESH
  // ------------------------------

  async function refreshAll() {
    await Promise.all([
      loadScoreboard(),
      loadEvents()
    ]);

    updateTime();
  }

  // ------------------------------
  // INITIAL CONNECTION
  // ------------------------------

  if (!API_URL || !API_URL.endsWith("/exec")) {

    showConnection(
      "Setup required: check the Apps Script Web App URL.",
      true
    );

    scoreboardEl.innerHTML =
      '<tr><td colspan="3" class="table-message">Apps Script connection is not configured.</td></tr>';

    eventsEl.innerHTML =
      '<div class="loading-card">Please configure the Apps Script URL.</div>';

  } else {

    refreshAll();

    window.setInterval(refreshAll, REFRESH_MS);

  }

})();
