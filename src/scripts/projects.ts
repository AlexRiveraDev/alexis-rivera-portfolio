import type { Project } from '../data/projects';
import { projectUi } from '../data/project-ui';

type ProjectImage = NonNullable<Project['desktop']>;

function setList(list: HTMLElement, values: string[]) {
  list.replaceChildren(...values.map((value) => {
    const item = document.createElement('li');
    item.textContent = value;
    return item;
  }));
  list.hidden = values.length === 0;
}

function selectTab<Id extends string>(tabs: HTMLButtonElement[], active: Id, key: (tab: HTMLButtonElement) => string | undefined) {
  for (const tab of tabs) {
    const selected = key(tab) === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
}

function addTabKeys(tabs: HTMLButtonElement[]) {
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('keydown', (event) => {
      let next: number;
      switch (event.key) {
        case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    });
  }
}

export function initializeProjects(root: HTMLElement) {
  const find = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const all = <T extends Element = HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const projects = new Map<string, Project>(
    (JSON.parse(find('[data-project-data]').textContent!) as Project[]).map((project) => [project.id, project]),
  );
  const assetBase = (root.dataset.assetBase || '/').replace(/\/?$/, '/');
  const text = projectUi[root.dataset.locale === 'es' ? 'es' : 'en'];

  const categoryTabs = all<HTMLButtonElement>('[data-category]');
  for (const tab of categoryTabs) {
    tab.addEventListener('click', () => {
      selectTab(categoryTabs, tab.dataset.category!, (button) => button.dataset.category);
      for (const button of categoryTabs) {
        find(`#${button.getAttribute('aria-controls')}`).hidden = button !== tab;
      }
    });
  }
  addTabKeys(categoryTabs);

  const dialog = find<HTMLDialogElement>('[data-project-dialog]');
  const dialogTabs = all<HTMLButtonElement>('[data-dialog-tab]');
  const dialogViews = all('[data-dialog-view]');
  const close = find<HTMLButtonElement>('[data-dialog-close]');
  const compact = window.matchMedia('(max-width: 820px), (max-height: 560px)');
  let activeView = 'info';
  let opener: HTMLElement | null = null;
  let pointerOnBackdrop = false;
  const capturesToReset = new Set<HTMLElement>();

  function resetVisibleCaptureScroll() {
    if (!dialog.open) return;
    for (const capture of capturesToReset) {
      // Hidden tabs cannot change their scroll position until revealed.
      if (capture.closest('[hidden]')) continue;
      capture.scrollTop = 0;
      capturesToReset.delete(capture);
    }
  }

  function showDialogView(view: string) {
    activeView = view;
    selectTab(dialogTabs, view, (tab) => tab.dataset.dialogTab);
    for (const panel of dialogViews) {
      panel.hidden = compact.matches && panel.dataset.dialogView !== view;
      if (compact.matches) {
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', `project-tab-${panel.dataset.dialogView}`);
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-labelledby');
      }
    }
    resetVisibleCaptureScroll();
  }

  for (const tab of dialogTabs) {
    tab.addEventListener('click', () => showDialogView(tab.dataset.dialogTab!));
  }
  addTabKeys(dialogTabs);
  compact.addEventListener('change', () => {
    const focused = document.activeElement;
    showDialogView(activeView);
    if (dialog.open && focused instanceof HTMLElement &&
      (focused.closest('[hidden]') || (!compact.matches && dialogTabs.includes(focused as HTMLButtonElement)))) {
      close.focus({ preventScroll: true });
    }
  });
  showDialogView(activeView);

  function showCapture(view: 'desktop' | 'mobile', asset: ProjectImage | null, projectTitle: string) {
    const area = find(`[data-dialog-image="${view}"]`);
    if (asset) {
      const image = new Image(asset.width, asset.height);
      image.alt = asset.alt ?? text.captureAlt(view, projectTitle);
      image.decoding = 'async';
      image.src = assetBase + asset.src;
      area.replaceChildren(image);
    } else {
      const message = document.createElement('p');
      message.className = 'project-capture-missing';
      message.textContent = text.captureMissing(view);
      area.replaceChildren(message);
    }
    capturesToReset.add(area);
  }

  function openCase(id: string, control: HTMLElement) {
    const project = projects.get(id);
    if (!project || dialog.open) return;
    opener = control;
    find('[data-dialog-title]').textContent = project.title;
    find('[data-dialog-category]').textContent =
      categoryTabs.find((tab) => tab.dataset.category === project.category)?.textContent?.trim() ?? text.project;
    find('[data-dialog-sector]').textContent = project.sector;
    find('[data-dialog-type]').textContent = project.siteType;
    find('[data-dialog-field-sector]').textContent = project.sector;
    const description = find('[data-dialog-description]');
    const [intro, ...details] = project.description;
    const summary = document.createElement('p');
    const summaryText = document.createElement('strong');
    summaryText.textContent = project.summary;
    summary.append(summaryText);
    const firstParagraph = document.createElement('p');
    firstParagraph.textContent = intro;
    const list = document.createElement('ul');
    for (const detail of details) {
      const item = document.createElement('li');
      const separator = detail.indexOf(': ');
      if (separator >= 0) {
        const label = document.createElement('strong');
        label.textContent = detail.slice(0, separator + 1);
        item.append(label, detail.slice(separator + 1));
      } else {
        item.textContent = detail;
      }
      list.append(item);
    }
    description.replaceChildren(summary, firstParagraph, list);
    setList(find('[data-dialog-tags]'), project.technologies);

    const link = find<HTMLAnchorElement>('[data-dialog-link]');
    if (project.url && /^https?:\/\//i.test(project.url)) {
      link.href = project.url;
      link.hidden = false;
    } else {
      link.removeAttribute('href');
      link.hidden = true;
    }

    showDialogView('info');
    showCapture('desktop', project.desktop, project.title);
    showCapture('mobile', project.mobile, project.title);
    control.dispatchEvent(new CustomEvent('portfolio:project-open', { bubbles: true }));
    dialog.showModal();
    close.focus({ preventScroll: true });
    find('[data-dialog-view="info"]').scrollTop = 0;
    description.scrollTop = 0;
    resetVisibleCaptureScroll();
  }

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('pointerdown', (event) => { pointerOnBackdrop = event.target === dialog; });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && pointerOnBackdrop) dialog.close();
    pointerOnBackdrop = false;
  });
  dialog.addEventListener('close', () => {
    opener?.focus({ preventScroll: true });
    opener = null;
    capturesToReset.clear();
    all('[data-dialog-image]').forEach((image) => image.replaceChildren());
  });

  for (const button of all<HTMLButtonElement>('[data-open-case]')) {
    button.addEventListener('click', () => openCase(button.dataset.openCase!, button));
  }

  const carousel = root.querySelector<HTMLElement>('[data-carousel]');
  if (!carousel) return;
  const stage = find('.project-stage');
  const slides = all('[data-slide]');
  const slideButtons = slides.map((slide) => slide.querySelector<HTMLButtonElement>('button')!);
  const websites = slides.map((slide) => projects.get(slide.dataset.slide!)!);
  const total = websites.length;
  const title = find('[data-carousel-title]');
  const summary = find('[data-carousel-summary]');
  const tags = find('[data-carousel-tags]');
  const caseButton = carousel.querySelector<HTMLButtonElement>('[data-open-case]')!;
  const counter = find('[data-counter]');
  const progress = find<HTMLProgressElement>('[data-carousel-progress]');
  const autoplayButton = find<HTMLButtonElement>('[data-autoplay-toggle]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const autoplayDelay = 5000;
  const dragThreshold = 8;
  const slideChangeThreshold = 36;
  let active = 0;
  let autoplayTimer: number | undefined;
  let manuallyPaused = false;
  let visible = false;
  let hovered = window.matchMedia('(hover: hover)').matches && carousel.matches(':hover');
  let keyboardNavigation = false;
  let suppressSlideClick = false;
  let gesture: { id: number; x: number; y: number; limit: number; axis: 'x' | 'y' | null } | null = null;

  const canAutoAdvance = () => {
    const focused = document.activeElement;
    const keyboardFocused = carousel.contains(focused) && (keyboardNavigation || focused?.matches(':focus-visible'));
    return total > 1 && visible && !manuallyPaused && !reducedMotion.matches && !document.hidden &&
      !carousel.closest('[hidden]') && !dialog.open && !hovered && !keyboardFocused && !gesture;
  };

  function restartAutoplay() {
    window.clearTimeout(autoplayTimer);
    if (canAutoAdvance()) {
      autoplayTimer = window.setTimeout(() => {
        if (canAutoAdvance()) selectProject(active + 1, true);
      }, autoplayDelay);
    }
  }

  function selectProject(index: number, automatic = false) {
    active = (index + total) % total;
    const project = websites[active];
    const wasFocused = slideButtons.some((button) => button === document.activeElement);

    for (const [index, slide] of slides.entries()) {
      let offset = (index - active + total) % total;
      if (offset > Math.floor(total / 2)) offset -= total;
      slide.dataset.offset = String(offset);
      const button = slideButtons[index];
      button.tabIndex = index === active ? 0 : -1;
      button.setAttribute('aria-label', index === active ? text.caseLabel(websites[index].title) : text.selectLabel(websites[index].title));
    }

    title.setAttribute('aria-live', automatic ? 'off' : 'polite');
    title.textContent = project.title;
    summary.textContent = project.summary;
    setList(tags, project.technologies.slice(0, 3));
    caseButton.dataset.openCase = project.id;
    counter.textContent = `${String(active + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    progress.value = active + 1;
    progress.setAttribute('aria-valuetext', text.position(active + 1, total));
    if (wasFocused) slideButtons[active].focus({ preventScroll: true });
    restartAutoplay();
  }

  function syncAutoplayControl() {
    autoplayButton.hidden = total < 2 || reducedMotion.matches;
    const action = manuallyPaused ? text.resume : text.pause;
    autoplayButton.textContent = action.text;
    autoplayButton.setAttribute('aria-label', action.label);
    restartAutoplay();
  }

  autoplayButton.addEventListener('click', () => {
    manuallyPaused = !manuallyPaused;
    syncAutoplayControl();
  });
  reducedMotion.addEventListener('change', syncAutoplayControl);
  document.addEventListener('visibilitychange', restartAutoplay);
  new MutationObserver(restartAutoplay).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .15;
    restartAutoplay();
  }, { threshold: .15 }).observe(carousel);

  carousel.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    restartAutoplay();
  });
  carousel.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovered = false;
    restartAutoplay();
  });
  carousel.addEventListener('pointerdown', () => { keyboardNavigation = false; });
  carousel.addEventListener('focusin', () => queueMicrotask(restartAutoplay));
  carousel.addEventListener('focusout', () => queueMicrotask(() => {
    if (!carousel.contains(document.activeElement)) keyboardNavigation = false;
    restartAutoplay();
  }));

  stage.addEventListener('dragstart', (event) => event.preventDefault());
  stage.addEventListener('pointerdown', (event) => {
    if (total < 2 || !event.isPrimary || event.button !== 0 || gesture || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('.project-slide-button');
    if (!button) return;
    suppressSlideClick = false;
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      limit: slideButtons[active].offsetWidth * .7,
      axis: null,
    };
    button.setPointerCapture(event.pointerId);
    restartAutoplay();
  });

  stage.addEventListener('pointermove', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < dragThreshold) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
    }
    if (gesture.axis !== 'x') return;
    stage.dataset.dragging = '';
    const dragX = Math.max(-gesture.limit, Math.min(gesture.limit, dx));
    stage.style.setProperty('--drag-x', `${dragX}px`);
  });

  function finishGesture(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const shouldChangeSlide = event.type === 'pointerup' && gesture.axis === 'x' && Math.abs(dx) >= slideChangeThreshold;
    suppressSlideClick = gesture.axis !== null;
    gesture = null;
    delete stage.dataset.dragging;
    stage.style.removeProperty('--drag-x');
    if (shouldChangeSlide) selectProject(active + (dx < 0 ? 1 : -1));
    else restartAutoplay();
  }

  stage.addEventListener('pointerup', finishGesture);
  stage.addEventListener('pointercancel', finishGesture);
  stage.addEventListener('lostpointercapture', finishGesture);

  for (const [index, button] of slideButtons.entries()) {
    button.addEventListener('click', (event) => {
      if (event.detail > 0 && suppressSlideClick) return;
      if (index === active) openCase(websites[index].id, button);
      else selectProject(index);
    });
  }

  for (const arrow of all<HTMLButtonElement>('[data-step]')) {
    arrow.addEventListener('click', () => selectProject(active + Number(arrow.dataset.step)));
  }
  carousel.addEventListener('keydown', (event) => {
    keyboardNavigation = true;
    restartAutoplay();
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = active - 1; break;
      case 'ArrowRight': next = active + 1; break;
      case 'Home': next = 0; break;
      case 'End': next = total - 1; break;
      default: return;
    }
    event.preventDefault();
    selectProject(next);
  });

  const catalog = find('[data-catalog]');
  const openCatalog = find<HTMLButtonElement>('[data-catalog-open]');
  openCatalog.addEventListener('click', () => {
    carousel.hidden = true;
    catalog.hidden = false;
    openCatalog.setAttribute('aria-expanded', 'true');
    const heading = find('[data-catalog-title]');
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'nearest' });
    restartAutoplay();
  });
  find('[data-catalog-close]').addEventListener('click', () => {
    catalog.hidden = true;
    carousel.hidden = false;
    openCatalog.setAttribute('aria-expanded', 'false');
    openCatalog.focus({ preventScroll: true });
    root.scrollIntoView({ block: 'start' });
    restartAutoplay();
  });
  syncAutoplayControl();
}
