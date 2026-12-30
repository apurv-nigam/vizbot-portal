import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Save, Check, Smartphone, X, AlertCircle, Plus } from "lucide-react";
import { apiRequest } from "@/lib/api";
import AppShell from "@/components/ProjectShell";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import TaskList from "@/components/WorkflowBuilder/TaskList";
import TaskEditor from "@/components/WorkflowBuilder/TaskEditor";
import QuestionEditor from "@/components/WorkflowBuilder/QuestionEditor";
import PhonePreview from "@/components/WorkflowBuilder/PhonePreview";
import { newTask, copyTask, copyField, validate, issueCount } from "@/components/WorkflowBuilder/model";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const snapshot = (layout, tasks) => JSON.stringify({ layout, tasks });

// Wide screens show the task list beside the questions; phones show one at a time. A question's settings open inside its row.
const DESKTOP = "(min-width: 1024px)";
function useIsDesktop() {
  const [is, setIs] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const h = () => setIs(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return is;
}

// Slide-over used for the agent preview.
function Drawer({ open, side, onClose, children, width }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/30 animate-[fadeIn_0.15s_ease-out]" onClick={onClose} />
      <div className={`absolute inset-y-0 ${side === "left" ? "left-0 border-r" : "right-0 border-l"} bg-white border-border shadow-[0_20px_48px_rgba(0,0,0,0.12)] flex flex-col max-w-[92vw]`} style={{ width }}>
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer"><X size={16} /></button>
        {children}
      </div>
    </div>
  );
}

export default function WorkflowBuilderPage() {
  const { getAccessTokenSilently } = useAuth0();
  const navigate = useNavigate();
  const { id: projectId, wid } = useParams();
  const id = wid || projectId;
  const basePath = wid ? `/projects/${projectId}` : "";

  const [workflowName, setWorkflowName] = useState("");
  const [layout, setLayout] = useState("multi_page");
  const [tasks, setTasks] = useState([]);
  const [savedSnap, setSavedSnap] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [selectedFieldId, setSelectedFieldId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [toast, setToast] = useState(null); // { message, undo }
  const [mobileView, setMobileView] = useState("tasks"); // phones: "tasks" | "questions"
  const isDesktop = useIsDesktop();
  const [previewDrawer, setPreviewDrawer] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const toastTimer = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await getAccessTokenSilently();
        const wf = await apiRequest(`/api/v1/workflows/${id}`, { token });
        if (cancelled) return;
        const l = wf.capture_config?.layout || "multi_page";
        const t = (wf.capture_config?.tasks || []).map((x) => ({ ...x, fields: x.fields || [] }));
        setWorkflowName(wf.name);
        setLayout(l);
        setTasks(t);
        setSavedSnap(snapshot(l, t));
        setSelectedTaskId(t[0]?.id ?? null);
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const dirty = savedSnap !== null && snapshot(layout, tasks) !== savedSnap;
  const issues = useMemo(() => validate(tasks), [tasks]);
  const nIssues = issueCount(issues);
  const selectedIndex = tasks.findIndex((t) => t.id === selectedTaskId);
  const selectedTask = tasks[selectedIndex];
  const selectedFieldIndex = selectedTask ? selectedTask.fields.findIndex((f) => f.id === selectedFieldId) : -1;
  const selectedField = selectedTask?.fields[selectedFieldIndex];
  const totalQuestions = tasks.reduce((n, t) => n + t.fields.length, 0);

  // Once every problem is fixed, stop highlighting.
  useEffect(() => { if (showIssues && nIssues === 0) { setShowIssues(false); setSaveError(null); } }, [showIssues, nIssues]);

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  function showToast(message, undo) {
    clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function selectTask(tid) { setSelectedTaskId(tid); setSelectedFieldId(null); if (tid) setMobileView("questions"); }
  function selectField(tid, fid) { setSelectedTaskId(tid); setSelectedFieldId(fid); setMobileView("questions"); }

  function addTask() {
    const t = newTask();
    setTasks((ts) => [...ts, t]);
    selectTask(t.id);
  }
  function updateTask(t) { setTasks((ts) => ts.map((x) => (x.id === t.id ? t : x))); }
  function duplicateTask(tid) {
    const i = tasks.findIndex((t) => t.id === tid);
    const copy = copyTask(tasks[i]);
    setTasks([...tasks.slice(0, i + 1), copy, ...tasks.slice(i + 1)]);
    selectTask(copy.id);
  }
  function deleteTask(tid) {
    const prev = tasks, prevSel = selectedTaskId;
    const i = tasks.findIndex((t) => t.id === tid);
    const next = tasks.filter((t) => t.id !== tid);
    setTasks(next);
    if (tid === selectedTaskId) { setSelectedTaskId(next[Math.min(i, next.length - 1)]?.id ?? null); setSelectedFieldId(null); }
    showToast(`Deleted “${prev[i].name || "Untitled task"}”`, () => { setTasks(prev); setSelectedTaskId(prevSel); });
  }
  function deleteField(fid) {
    const prev = tasks;
    const task = tasks.find((t) => t.fields.some((f) => f.id === fid));
    const field = task.fields.find((f) => f.id === fid);
    setTasks(tasks.map((t) => (t.id === task.id ? { ...t, fields: t.fields.filter((f) => f.id !== fid) } : t)));
    if (selectedFieldId === fid) setSelectedFieldId(null);
    showToast(`Deleted “${field.label || "Untitled question"}”`, () => setTasks(prev));
  }

  function setSelectedTaskFields(fn) { updateTask({ ...selectedTask, fields: fn(selectedTask.fields) }); }
  function updateField(f) { setSelectedTaskFields((fs) => fs.map((x) => (x.id === f.id ? f : x))); }
  function duplicateField() {
    const copy = copyField(selectedField);
    setSelectedTaskFields((fs) => [...fs.slice(0, selectedFieldIndex + 1), copy, ...fs.slice(selectedFieldIndex + 1)]);
    setSelectedFieldId(copy.id);
  }
  function moveField(dir) {
    const i = selectedFieldIndex, j = i + dir;
    setSelectedTaskFields((fs) => { const next = [...fs]; [next[i], next[j]] = [next[j], next[i]]; return next; });
  }

  const save = useCallback(async () => {
    if (saving) return;
    if (nIssues > 0) {
      setShowIssues(true);
      setSaveError(`${nIssues} thing${nIssues === 1 ? "" : "s"} to fix before saving`);
      // Jump to the first problem.
      const firstTaskId = tasks.find((t) => issues[t.id])?.id;
      const firstFieldId = firstTaskId && Object.keys(issues[firstTaskId].fields)[0];
      selectField(firstTaskId, firstFieldId || null);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const token = await getAccessTokenSilently();
      await apiRequest(`/api/v1/workflows/${id}`, { token, method: "PATCH", body: { capture_config: { layout, tasks } } });
      setSavedSnap(snapshot(layout, tasks));
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
    } catch (err) {
      setSaveError(err.message || "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }, [saving, nIssues, issues, tasks, layout, id, getAccessTokenSilently]);

  // Cmd/Ctrl+S saves.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const goBack = () => navigate(`${basePath}/workflows/${id}`);

  if (loading || loadError) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center py-32 gap-3">
          {loading ? <Loader2 size={16} className="animate-spin text-text-muted" /> : (
            <>
              <p className="text-lg text-text-secondary">Couldn't load this workflow: {loadError}</p>
              <Button variant="secondary" size="sm" onClick={goBack}>Back</Button>
            </>
          )}
        </div>
      </AppShell>
    );
  }

  const taskList = (
    <TaskList
      tasks={tasks}
      selectedId={selectedTaskId}
      issues={showIssues ? issues : {}}
      onSelect={selectTask}
      onAdd={addTask}
      onReorder={setTasks}
      onDuplicate={duplicateTask}
      onDelete={deleteTask}
    />
  );
  const preview = (
    <PhonePreview
      workflowName={workflowName}
      tasks={tasks}
      layout={layout}
      onLayoutChange={setLayout}
      selectedTaskId={selectedTaskId}
      selectedFieldId={selectedFieldId}
      onSelectTask={selectTask}
      onSelectField={selectField}
    />
  );

  const questionEditor = selectedField && (
    <QuestionEditor
      key={selectedField.id}
      task={selectedTask}
      field={selectedField}
      index={selectedFieldIndex}
      count={selectedTask.fields.length}
      issues={issues[selectedTask.id]?.fields[selectedField.id]}
      showIssues={showIssues}
      onChange={updateField}
      onDuplicate={duplicateField}
      onDelete={() => deleteField(selectedField.id)}
      onMove={moveField}
      onClose={() => setSelectedFieldId(null)}
    />
  );

  return (
    <AppShell>
      <div className="flex flex-col h-[calc(100dvh-64px)] lg:h-dvh">
        {/* Top bar */}
        <header className="shrink-0 bg-white border-b border-border px-3 sm:px-6 h-[64px] flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => (!isDesktop && mobileView === "questions" && tasks.length ? (setSelectedFieldId(null), setMobileView("tasks")) : dirty ? setConfirmLeave(true) : goBack())}
            aria-label={!isDesktop && mobileView === "questions" && tasks.length ? "Back to tasks" : "Back to workflow"}
            className="p-2.5 -ml-2.5 lg:p-1.5 lg:-ml-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-canvas transition-colors cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-text-primary tracking-[-0.2px] truncate">{workflowName}</h1>
            <p className="text-base text-text-muted truncate">
              Workflow builder · {tasks.length} task{tasks.length === 1 ? "" : "s"} · {totalQuestions} question{totalQuestions === 1 ? "" : "s"}
            </p>
          </div>

          <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => setPreviewDrawer(true)} title="See what the agent will see">
            <Smartphone size={14} /> Preview
          </Button>

          <span className="hidden sm:flex items-center gap-1.5 text-base font-medium text-text-muted whitespace-nowrap" aria-live="polite">
            {saving ? null : dirty ? (
              <><span className="w-1.5 h-1.5 rounded-full bg-[#CA8A04]" /> Unsaved changes</>
            ) : justSaved ? (
              <><Check size={13} className="text-[#16A34A]" /> Saved</>
            ) : "All changes saved"}
          </span>
          <Button size="sm" onClick={save} disabled={saving || (!dirty && !showIssues)} className="gap-1.5" title={`Save (${isMac ? "⌘" : "Ctrl+"}S)`}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
          </Button>
        </header>

        {saveError && (
          <div className="shrink-0 flex items-center gap-2 px-6 py-2 bg-[#FEF2F2] border-b border-[#FECACA] text-md text-[#DC2626]">
            <AlertCircle size={14} /> {saveError}
          </div>
        )}

        {tasks.length === 0 ? (
          <div className="flex-1 overflow-y-auto px-4">
            <div className="max-w-[440px] mx-auto mt-[10vh] bg-white rounded-xl border border-border shadow-[0_1px_3px_rgba(0,0,0,0.04)] px-8 py-12 text-center">
              <h2 className="text-2xl font-bold text-text-primary mb-2">Build the checklist</h2>
              <p className="text-lg text-text-secondary leading-relaxed mb-7">
                A workflow is a list of tasks. Each task has questions the field agent answers on site: photos, yes/no checks, choices, readings.
              </p>
              <Button onClick={addTask} className="gap-1.5"><Plus size={15} /> Add the first task</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 min-h-0">
            <aside className={`${mobileView === "tasks" ? "block" : "hidden"} lg:block w-full lg:w-[264px] shrink-0 bg-white lg:border-r border-border`}>{taskList}</aside>

            <section className={`${mobileView === "questions" ? "block" : "hidden"} lg:block flex-1 min-w-0`}>
              {selectedTask && (
                <TaskEditor
                  key={selectedTask.id}
                  task={selectedTask}
                  index={selectedIndex}
                  total={tasks.length}
                  issues={issues[selectedTask.id]}
                  showIssues={showIssues}
                  selectedFieldId={selectedFieldId}
                  onSelectField={setSelectedFieldId}
                  onChange={updateTask}
                  editor={questionEditor}
                />
              )}
            </section>

          </div>
        )}
      </div>

      <Drawer open={previewDrawer} side="right" width={390} onClose={() => setPreviewDrawer(false)}>{preview}</Drawer>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-4 pl-4 pr-2 py-2 rounded-xl bg-[#1A1D23] text-white text-md shadow-[0_20px_48px_rgba(0,0,0,0.2)] animate-[fadeIn_0.2s_ease-out]">
          <span className="max-w-[320px] truncate">{toast.message}</span>
          <button onClick={() => { toast.undo(); setToast(null); }} className="px-2.5 py-1 rounded-md font-semibold text-[#93B4E8] hover:bg-white/10 cursor-pointer">Undo</button>
        </div>
      )}

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={goBack}
        title="Leave without saving?"
        description="Your changes to this workflow haven't been saved and will be lost."
        confirmLabel="Discard changes"
        confirmVariant="destructive"
      />
    </AppShell>
  );
}
