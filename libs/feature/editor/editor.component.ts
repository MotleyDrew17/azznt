import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { GraphService } from '../../core/shared/services/graph.service';
import { DialogService } from '../../core/shared/services/dialog.service';
import { EditorDialogKind } from './editor-dialog/editor-dialog.component';
import { WorkFieldComponent } from './work-field/work-field.component';
import { QuestMenuComponent } from './quest-menu/quest-menu.component';

@Component({
  selector: 'gm-editor',
  templateUrl: './editor.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './editor.component.scss',
  imports: [WorkFieldComponent, QuestMenuComponent]
})
export class EditorComponent implements OnInit {
  private dialogService = inject(DialogService);
  private host = inject(ElementRef<HTMLElement>);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  graphService = inject(GraphService);
  graph = this.graphService.graph;

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const root = params.get('root');
      if (root) this.graphService.openStoryline(root);
      else this.graphService.openEmpty();
    });
  }
  // Размер квеста при создании сюжетной линии по центру поля
  #nodeSize = 48;

  openStorylineDialog(): void {
    const center = this.#fieldCenter();
    this.dialogService.openEditorDialog({
      kind: EditorDialogKind.Storyline,
      name: '',
      description: '',
      pos_x: center.x,
      pos_y: center.y,
    });
  }

  openQuestDialog(): void {
    this.dialogService.openEditorDialog({
      kind: EditorDialogKind.Quest,
      name: '',
      description: '',
    });
  }

  #fieldCenter(): { x: number; y: number } {
    const field = this.host.nativeElement;
    return {
      x: Math.max(0, (field.clientWidth - this.#nodeSize) / 2),
      y: Math.max(0, (field.clientHeight - this.#nodeSize) / 2),
    };
  }

  openEditQuestDialog(): void {
    this.dialogService.openEditorDialog({
      kind: EditorDialogKind.Edit,
      name: '',
      description: '',
    });
  }
}
