import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { HintDirective } from '../../directives/hint.directive';
import { AuthService } from '../../services/auth.service';

interface NavRoute {
  label: string;
  path: string;
  icon: string;
  active: (path: string) => boolean;
}

@Component({
  selector: 'gm-nav-menu',
  imports: [RouterLink, HintDirective],
  templateUrl: './nav-menu.component.html',
  styleUrl: './nav-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class NavMenuComponent {
  private router = inject(Router);
  private host = inject(ElementRef<HTMLElement>);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  readonly open = signal(false);
  readonly logged = this.auth.logged;
  readonly leaving = signal(false);
  readonly path = signal(this.#path(this.router.url));
  readonly routes: NavRoute[] = [
    {
      label: 'Сюжетные линии',
      path: '/storylines',
      icon: 'storylines',
      active: (path) => path === '/storylines' || path === '/quest-tree' || path === '/editor',
    },
    {
      label: 'Навыки',
      path: '/skills',
      icon: 'skills',
      active: (path) => path === '/skills' || path.startsWith('/skill/'),
    },
    {
      label: 'Настройки',
      path: '/settings',
      icon: 'settings',
      active: (path) => path === '/settings' || path.startsWith('/settings/'),
    },
    {
      label: 'Тест',
      path: '/test',
      icon: 'user',
      active: (path) => path === '/test',
    },
  ];

  constructor() {
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.path.set(this.#path(this.router.url));
      this.open.set(false);
    });
  }

  toggle(): void {
    this.open.update((open) => !open);
  }

  // Выход и переход на экран входа
  logout(): void {
    if (this.leaving()) return;
    this.leaving.set(true);
    this.auth.signOut().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (left) => {
        this.leaving.set(false);
        if (!left) return;
        this.open.set(false);
        void this.router.navigateByUrl('/auth');
      },
      error: () => {
        this.leaving.set(false);
      },
    });
  }

  isActive(route: NavRoute): boolean {
    return route.active(this.path());
  }

  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.open.set(false);
  }

  #path(url: string): string {
    return url.split('?')[0].split('#')[0];
  }
}
