import { booleanAttribute, Directive, effect, ElementRef, inject, input, OnDestroy, output, Renderer2 } from '@angular/core';

@Directive({
  selector: 'input.control[controlIcon]',
  standalone: true,
})
export class ControlIconDirective implements OnDestroy {
  readonly controlIcon = input.required<string>();
  readonly controlIconActive = input(false, { transform: booleanAttribute });
  readonly controlIconClick = output<void>();

  private element = inject(ElementRef<HTMLInputElement>);
  private renderer = inject(Renderer2);
  private unlistens: Array<() => void> = [];
  private iconName = '';

  constructor() {
    const field = this.element.nativeElement;
    const parent = field.parentElement;
    if (!parent) return;

    const wrap = this.renderer.createElement('span');
    this.renderer.addClass(wrap, 'control-icon');
    this.renderer.insertBefore(parent, wrap, field);
    this.renderer.appendChild(wrap, field);

    const button = this.renderer.createElement('button');
    this.renderer.setAttribute(button, 'type', 'button');
    this.renderer.addClass(button, 'control__icon');
    const glyph = this.renderer.createElement('span');
    this.renderer.addClass(glyph, 'control__icon-glyph');
    this.renderer.appendChild(button, glyph);
    this.renderer.appendChild(wrap, button);

    this.unlistens.push(
      this.renderer.listen(button, 'mousedown', (event: MouseEvent) => event.preventDefault()),
      this.renderer.listen(button, 'click', () => this.controlIconClick.emit()),
    );

    effect(() => {
      const name = this.controlIcon();
      if (!name || name === this.iconName) return;
      if (this.iconName) this.renderer.removeClass(glyph, `control__icon-glyph_${this.iconName}`);
      this.renderer.addClass(glyph, `control__icon-glyph_${name}`);
      this.iconName = name;
    });

    effect(() => {
      button.classList.toggle('control__icon_active', this.controlIconActive());
    });
  }

  ngOnDestroy(): void {
    for (const unlisten of this.unlistens) unlisten();
  }
}
