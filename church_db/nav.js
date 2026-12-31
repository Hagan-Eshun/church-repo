function closeCompactMenu(group, button) {
  group.classList.remove('is-open');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Open menu');
}

const pageName = window.location.pathname.split('/').pop();
if (pageName && pageName !== 'index.html' && !document.querySelector('.site-back-button')) {
  const nav = document.querySelector('header nav');
  if (nav) {
    const header = nav.closest('header');
    header.classList.add('has-back-button');
    const backButton = document.createElement('button');
    backButton.className = 'back-button';
    backButton.type = 'button';
    backButton.textContent = '←';
    backButton.addEventListener('click', () => {
      if (window.history.length > 1) window.history.back();
      else window.location.href = 'index.html';
    });
    header.append(backButton);
  }
}

document.querySelectorAll('header nav, .tabs').forEach((group, index) => {
  const items = [...group.children].filter(item => item.matches('a, button'));
  if (items.length <= 3) return;

  const button = document.createElement('button');
  button.className = 'more-menu-toggle';
  button.type = 'button';
  button.textContent = '⋮';
  button.setAttribute('aria-label', 'Open menu');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', group.id || `compact-menu-${index + 1}`);
  if (!group.id) group.id = button.getAttribute('aria-controls');

  const wrapper = document.createElement('div');
  wrapper.className = 'compact-menu-wrapper';
  group.classList.add('compact-menu');
  if (group.classList.contains('tabs')) wrapper.classList.add('compact-tabs-wrapper');
  if (group.matches('header nav')) {
    group.parentElement.classList.add('has-compact-menu');
    group.parentElement.insertBefore(wrapper, group.parentElement.firstChild);
  } else {
    group.parentElement.insertBefore(wrapper, group);
  }
  wrapper.append(button, group);

  button.addEventListener('click', () => {
    const isOpen = group.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  });

  group.addEventListener('click', event => {
    if (event.target.closest('a, button')) closeCompactMenu(group, button);
  });

  document.addEventListener('click', event => {
    if (!group.contains(event.target) && !button.contains(event.target)) {
      closeCompactMenu(group, button);
    }
  });

  group.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeCompactMenu(group, button);
      button.focus();
    }
  });
});

document.querySelectorAll('.social-links a[href="#"]').forEach(link => {
  link.addEventListener('click', event => event.preventDefault());
});
