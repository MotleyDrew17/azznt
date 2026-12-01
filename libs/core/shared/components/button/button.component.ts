import { booleanAttribute, Component, inject, input } from '@angular/core';
import { DisabledDirective } from '../../directives/disabled.directive';

export type ButtonVariant = 'neutral' | 'confirm' | 'reject';

@Component({
  selector: 'gm-button',
  imports: [DisabledDirective],
  templateUrl: './button.component.html',
  styleUrl: './button.component.scss',
  standalone: true,
  host: {
    '[style.width]': 'width()',
  },
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('neutral');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly width = input<string>();
  readonly type = input<'button' | 'submit'>('button');

  private hostDisabled = inject(DisabledDirective, { optional: true, self: true });

  get isDisabled(): boolean {
    return this.disabled() || !!this.hostDisabled?.appDisabled;
  }
}
