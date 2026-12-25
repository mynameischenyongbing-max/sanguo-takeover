import type { Game } from '../game/Game';

export class ToastView {
  private lastHtml = '';

  constructor(
    private root: HTMLElement,
    private game: Game,
  ) {}

  public render(): void {
    const visible =
      this.game.screen === 'playing' && this.game.toasts.length > 0;
    if (!visible) {
      if (this.lastHtml !== '') {
        this.lastHtml = '';
        this.root.innerHTML = '';
        this.root.style.display = 'none';
      }
      return;
    }

    this.root.style.display = 'flex';
    const current = this.game.toasts[this.game.toasts.length - 1];
    const html = `
      <div class="toast-banner">
        <span class="toast-cat">${current.category ?? '事件'}</span>
        <strong class="toast-title">${current.title}</strong>
        <span class="toast-text">${current.text}</span>
      </div>
    `;

    if (html !== this.lastHtml) {
      this.lastHtml = html;
      this.root.innerHTML = html;
    }
  }
}
