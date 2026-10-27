const postsContainer = document.getElementById('scripturePosts');
const status = document.getElementById('scriptureStatus');
const announcementsContainer = document.getElementById('weeklyAnnouncements');
const announcementStatus = document.getElementById('announcementStatus');

async function loadScripturePosts() {
  try {
    const posts = await API.scripturePosts();
    if (!posts.length) {
      status.textContent = 'There are no reflections to display yet. Please check back soon.';
      return;
    }
    status.textContent = '';
    postsContainer.innerHTML = posts.map(post => `
      <article class="scripture-post">
        ${post.image ? `<img class="scripture-image" src="${esc(post.image)}" alt="${esc(post.title)}">` : ''}
        <div class="scripture-copy">
          <h3>${esc(post.title)}</h3>
          <p class="scripture-reference">${esc(post.reference)}</p>
          <p class="scripture-explanation">${esc(post.explanation)}</p>
        </div>
      </article>
    `).join('');
  } catch (error) {
    status.textContent = `Reflections could not be loaded: ${error.message}`;
  }
}

async function loadWeeklyAnnouncements() {
  try {
    const announcements = await API.weeklyAnnouncements();
    if (!announcements.length) {
      announcementStatus.textContent = 'There are no weekly announcements right now.';
      return;
    }
    announcementStatus.textContent = '';
    announcementsContainer.innerHTML = announcements.map(announcement => `
      <article class="weekly-announcement">
        <p class="announcement-week">Week of ${esc(new Date(`${announcement.week_of}T00:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))}</p>
        <h3>${esc(announcement.title)}</h3>
        <p class="announcement-content">${esc(announcement.content)}</p>
      </article>
    `).join('');
  } catch (error) {
    announcementStatus.textContent = `Weekly announcements could not be loaded: ${error.message}`;
  }
}

loadScripturePosts();
loadWeeklyAnnouncements();
