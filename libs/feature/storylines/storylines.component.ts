import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DialogService } from '../../core/shared/services/dialog.service';
import { GraphService } from '../../core/shared/services/graph.service';
import { RestApiService } from '../../core/shared/services/rest-api.service';
import { StorylineComponent } from './storyline/storyline.component';

interface RootQuestCard {
  id: string;
  name: string;
}

@Component({
  selector: 'gm-storylines',
  imports: [StorylineComponent],
  templateUrl: './storylines.component.html',
  styleUrl: './storylines.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorylinesComponent implements OnInit {
  private router = inject(Router);
  private graphService = inject(GraphService);
  private dialogService = inject(DialogService);
  private api = inject(RestApiService);

  readonly roots = signal<RootQuestCard[]>([]);

  ngOnInit(): void {
    this.#load();
  }

  // Пустой редактор, новая линия создаётся там
  create(): void {
    this.graphService.openEmpty();
    void this.router.navigateByUrl('/quest-tree');
  }

  // Открыть проект
  open(id: string): void {
    void this.router.navigate(['/quest-tree'], { queryParams: { root: id } });
  }

  // Удалить проект
  remove(root: RootQuestCard): void {
    this.dialogService.openConfirmDialog({
      title: 'Удалить сюжетную линию',
      message: `«${root.name}» будет удалена.`,
      okLabel: 'Удалить',
      onOk: () => {
        this.api.deleteRoot(root.id).subscribe({
          next: () => {
            this.graphService.removeStoryline(root.id);
            this.#load();
          },
          error: (error) => console.log('delete root', error),
        });
      },
    });
  }

  #load(): void {
    this.api.rootQuests().subscribe({
      next: (body) => {
        this.roots.set((body.quests ?? []).map((quest) => ({
          id: String(quest.id),
          name: quest.name.trim() || 'Без названия',
        })));
      },
      error: (error) => console.log('root quests', error),
    });
  }
}
