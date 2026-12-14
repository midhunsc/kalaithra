
(() => {
  "use strict";

  // ----------------------------------
  // CONFIGURATION
  // ----------------------------------

  const CONFIG = window.KALAITHRA_CONFIG || {};

  const API_URL =
    "https://script.google.com/macros/s/AKfycbyhCgwZjMbpY1T7-WP3aWsjspQex65CwKMROvDfxsB7plhPhV-FG55ZgSfBe7osX7Dc/exec";

  const REFRESH_MS =
    Number(CONFIG.REFRESH_INTERVAL_MS) || 30000;

  const PAGE_SIZE =
    Number(CONFIG.INITIAL_RESULTS_COUNT) || 6;

  const PAGE_INCREMENT =
    Number(CONFIG.RESULTS_INCREMENT) || 6;


  // ----------------------------------
  // HTML ELEMENTS
  // ----------------------------------

  const scoreboardEl = document.getElementById("scoreboard");
  const eventsEl = document.getElementById("events");
  const searchEl = document.getElementById("eventSearch");
  const noResultsEl = document.getElementById("noResults");

  const moreBtn = document.getElementById("viewMoreBtn");
  const lessBtn = document.getElementById("viewLessBtn");

  const updatedEl = document.getElementById("lastUpdated");
  const countEl = document.getElementById("resultCount");
  const connectionEl = document.getElementById("connectionMessage");


  // ----------------------------------
  // APPLICATION STATE
  // ----------------------------------

  let allPublishedEvents = [];
  let filteredEvents = [];

  let visibleCount = PAGE_SIZE;

  let lastScoreSignature = "";
  let lastEventSignature = "";


  // ----------------------------------
  // API CONNECTION
  // ----------------------------------

  const endpoint = (tab) =>
    `${API_URL}?sheet=${encodeURIComponent(tab)}`;


  async function fetchSheet(tab) {
    const response = await fetch(endpoint(tab), {
      method: "GET",
      cache: "no-store",
      redirect: "follow"
    });

    if (!response.ok) {
      throw new Error("Data unavailable");
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Invalid data");
    }

    return data;
  }


  // ----------------------------------
  // COMMON FUNCTIONS
  // ----------------------------------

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
    if (!connectionEl) return;

    connectionEl.textContent = message;
    connectionEl.classList.toggle("is-error", isError);
  }


  // ----------------------------------
  // DEPARTMENT SCOREBOARD
  // ----------------------------------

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


  // ----------------------------------
  // EVENT RESULTS
  // ----------------------------------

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


  // ----------------------------------
  // RENDER EVENT RESULTS
  // ----------------------------------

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


  // ----------------------------------
  // SEARCH
  // ----------------------------------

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


  // ----------------------------------
  // LOAD SCOREBOARD
  // ----------------------------------

  async function loadScoreboard() {

    try {

      const rows = await fetchSheet("scoreboard");

      const signature = JSON.stringify(rows);

      if (signature !== lastScoreSignature) {

        lastScoreSignature = signature;

        renderScoreboard(rows);
      }

    } catch (error) {

      if (!lastScoreSignature) {

        scoreboardEl.innerHTML =
          '<tr><td colspan="3" class="table-message error-text">Unable to load scores. Please try again later.</td></tr>';
      }

      showConnection(
        "Unable to refresh results. Please try again later.",
        true
      );
    }
  }


  // ----------------------------------
  // LOAD EVENT RESULTS
  // ----------------------------------

  async function loadEvents() {

    try {

      // Fetch event data.
      const rows = await fetchSheet("events");

      // Filter published results and sort by publication time.
      const published = rows

        .filter(eventHasPublishedStatus)

        .sort((a, b) => {

          const timeA = Date.parse(a.PublishedAt) || 0;
          const timeB = Date.parse(b.PublishedAt) || 0;

          // Latest publication first.
          if (timeA !== timeB) {
            return timeB - timeA;
          }

          // Fallback: higher item number first.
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

      if (!lastEventSignature) {

        eventsEl.innerHTML =
          '<div class="loading-card error-text">Unable to load event results. Please try again later.</div>';
      }

      showConnection(
        "Unable to refresh results. Please try again later.",
        true
      );
    }
  }


  // ----------------------------------
  // LAST UPDATED TIME
  // ----------------------------------

  function updateTime() {

    const now = new Date();

    updatedEl.textContent =
      `UPDATED ${now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      })}`;
  }


  // ----------------------------------
  // VIEW MORE BUTTON
  // ----------------------------------

  moreBtn.addEventListener("click", () => {

    visibleCount += PAGE_INCREMENT;

    renderEvents();
  });


  // ----------------------------------
  // VIEW LESS BUTTON
  // ----------------------------------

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


  // ----------------------------------
  // SEARCH EVENTS
  // ----------------------------------

  searchEl.addEventListener("input", applySearch);


  // ----------------------------------
  // CLEAR SEARCH
  // ----------------------------------

  document
    .getElementById("clearSearch")
    .addEventListener("click", () => {

      searchEl.value = "";

      applySearch();

      searchEl.focus();
    });


  // ----------------------------------
  // AUTOMATIC REFRESH
  // ----------------------------------

  async function refreshAll() {

    await Promise.all([
      loadScoreboard(),
      loadEvents()
    ]);

    updateTime();
  }


  // ----------------------------------
  // INITIAL CONNECTION
  // ----------------------------------

  refreshAll();

  window.setInterval(refreshAll, REFRESH_MS);

})();
