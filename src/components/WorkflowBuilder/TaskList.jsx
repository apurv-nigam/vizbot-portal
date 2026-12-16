import { useState } from "react";
import { Plus, GripVertical, Copy, Trash2, MoreHorizontal } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

function TaskRow({ task, index, selected, hasIssue, onSelect, onDuplicate, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const [menuOpen, setMenuOpen] = useState(false);
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : "auto", position: "relative" };
  const n = task.fields.length;

  return (
    <div ref={setNodeRef} style={style} className={isDragging ? "opacity-70" : ""}>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}
        className={`group flex items-center gap-2 pl-1 pr-1.5 py-3 lg:py-2 rounded-lg cursor-pointer transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${
          selected ? "bg-accent-light" : "hover:bg-canvas"
        }`}
      >
        <span
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to reorder"
          className="p-1.5 lg:p-0.5 cursor-grab active:cursor-grabbing touch-none text-text-disabled lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-opacity"
        >
          <GripVertical size={14} />
        </span>
        <span className={`w-5 text-center text-sm font-semibold shrink-0 ${selected ? "text-accent" : "text-text-muted"}`}>{index + 1}</span>
        <span className="text-[17px] leading-none shrink-0">{task.icon || "📋"}</span>
        <div className="flex-1 min-w-0">
          <p className={`text-lg lg:text-md truncate ${task.name ? "text-text-primary" : "text-text-muted italic"} ${selected ? "font-semibold" : "font-medium"}`}>
            {task.name || "Untitled task"}
          </p>
          <p className="text-sm text-text-muted">{n === 0 ? "No questions" : `${n} question${n === 1 ? "" : "s"}`}{task.repeat_for === "opco" ? " · per operator" : ""}{task.site_types?.length ? ` · ${task.site_types.join(", ")} only` : ""}</p>
        </div>
        {hasIssue && <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0" title="Needs attention" />}
        <div className="relative shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); setMenuOpen((o) => !o); }}
            aria-label="Task actions"
            className={`p-2.5 lg:p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-white transition-all cursor-pointer ${menuOpen ? "opacity-100" : "lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"}`}
          >
            <MoreHorizontal size={15} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); }} />
              <div className="absolute right-0 top-full mt-1 z-30 w-[150px] bg-white rounded-lg border border-border shadow-[0_10px_32px_rgba(0,0,0,0.07),0_2px_8px_rgba(0,0,0,0.03)] p-1">
                <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onDuplicate(); }} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-md text-text-secondary hover:bg-surface-hover cursor-pointer">
                  <Copy size={13} /> Duplicate
                </button>
                <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onDelete(); }} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-md text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer">
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TaskList({ tasks, selectedId, issues, onSelect, onAdd, onReorder, onDuplicate, onDelete }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const from = tasks.findIndex((t) => t.id === active.id);
    const to = tasks.findIndex((t) => t.id === over.id);
    onReorder(arrayMove(tasks, from, to));
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <p className="text-sm font-bold uppercase tracking-[0.8px] text-text-muted">Tasks · {tasks.length}</p>
        <p className="lg:hidden text-sm text-text-muted">Tap a task to open it</p>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            {tasks.map((t, i) => (
              <TaskRow
                key={t.id}
                task={t}
                index={i}
                selected={t.id === selectedId}
                hasIssue={!!issues[t.id]}
                onSelect={() => onSelect(t.id)}
                onDuplicate={() => onDuplicate(t.id)}
                onDelete={() => onDelete(t.id)}
              />
            ))}
          </SortableContext>
        </DndContext>
        <button
          onClick={onAdd}
          className="w-full mt-1 flex items-center gap-2 px-3 py-3.5 lg:py-2.5 rounded-lg border border-dashed border-border text-md font-medium text-text-secondary hover:border-accent hover:text-accent hover:bg-accent-light/50 transition-colors cursor-pointer"
        >
          <Plus size={14} /> Add task
        </button>
      </div>
    </div>
  );
}
