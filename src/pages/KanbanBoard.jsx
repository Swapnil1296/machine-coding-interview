import React, { useEffect, useMemo, useReducer, useState } from "react";

const initialBoard = {
  columns: [
    { label: "TO DO", id: "todo", taskIds: ["task-1", "task-2"] },
    { label: "IN PROGRESS", id: "inprogress", taskIds: ["task-3"] },
    { label: "IN REVIEW", id: "inreview", taskIds: ["task-4"] },
    { label: "DONE", id: "done", taskIds: ["task-5"] },
  ],

  tasks: {
    "task-1": {
      id: "task-1",
      title: "Build login page",
      description: "Implement authentication UI",
      priority: "high",
      status: "todo",
      dueDate: "2026-12-01",
      labels: ["Frontend"],
    },
    "task-2": {
      id: "task-2",
      title: "Login api Implementation",
      description: "Implement authentication UI",
      priority: "low",
      status: "todo",
      dueDate: "2026-12-01",
      labels: ["Backend"],
    },
    "task-3": {
      id: "task-3",
      title: "Implement page sanitization",
      description: "Implement authentication UI",
      priority: "high",
      status: "inprogress",
      dueDate: "2026-12-01",
      labels: ["Frontend"],
    },
    "task-4": {
      id: "task-4",
      title: "CR3016 ",
      description: "Minize minimum entry age",
      priority: "medium",
      status: "inreview",
      dueDate: "2026-12-01",
      labels: ["Frontend"],
    },
    "task-5": {
      id: "task-5",
      title: "CR3015 ",
      description: "Add validation for minimum entry age",
      priority: "medium",
      status: "done",
      dueDate: "2026-12-01",
      labels: ["Frontend"],
    },
  },
};
const initialFilters = {
  search: "", // free-text on title/description
  priority: [], // ["high", "low"]
  status: [], // ["todo", "done"]  (column ids)
  labels: [], // ["Frontend", "Backend"]
  dueDate: null, // "2026-12-01" (exact date)
};

// The priorities a task can have. `value` is what is stored on the task,
// `label` is what the user sees.
const PRIORITY_OPTIONS = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];
const LABEL_OPTIONS = [
  // `value` is saved on the task and used by the label filter, so it must be
  // written exactly like the labels of the existing tasks ("Frontend", not "frontend").
  { value: "Frontend", label: "Frontend" },
  { value: "Backend", label: "Backend" },
  { value: "BA", label: "BA" },
  { value: "DEV OPS", label: "DEV OPS" },
];
const STORAGE_KEY = "kanban-board";

// Read the saved board. If nothing is saved, or the saved text is broken,
// start from the default board.
function loadBoard() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialBoard;
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.columns) || !parsed.tasks) {
      return initialBoard;
    }
    return parsed;
  } catch {
    return initialBoard;
  }
}

const initialState = {
  board: initialBoard,
  filters: initialFilters,
};

function reducer(state, action) {
    
  switch (action.type) {
    
    case "ADD_TASK": {
      // The id is created by whoever dispatches, so the reducer stays predictable
      // (it gives the same result every time it is called with the same action).
      const { id, title, description, priority, status, dueDate, labels = [] } =
        action.payload;

      // 1. `status` is the id of the column the task is added to ("todo", "done", ...).
      const column = state.board.columns.find((col) => col.id === status);

      // 2. Do nothing if the column does not exist or the id is already used,
      //    so we never create a task that no column points to.
      if (!column || state.board.tasks[id]) return state;

      // 3. Build the new task object
      const newTask = {
        id,
        title,
        description,
        priority,
        status: column.id,
        dueDate,
        labels,
      };

      // 4. Return the WHOLE state with a NEW board inside it (immutable update).
      //    The old code returned only the board, so `state.board` and
      //    `state.filters` disappeared and the page broke.
      return {
        ...state,
        board: {
          ...state.board,
          tasks: { ...state.board.tasks, [id]: newTask },
          columns: state.board.columns.map((col) =>
            col.id === column.id
              ? { ...col, taskIds: [...col.taskIds, id] }
              : col,
          ),
        },
      };
    }
    case "DELETE_TASK": {
      const id = action.payload.id;
      if (!state.board.tasks[id]) return state;

      // Copy the tasks object, then remove this one task.
      // Other tasks stay exactly as they were.
      const tasks = { ...state.board.tasks };
      delete tasks[id];

      return {
        ...state,
        board: {
          ...state.board,
          tasks,
          columns: state.board.columns.map((col) => ({
            ...col,
            taskIds: col.taskIds.filter((taskId) => taskId !== id),
          })),
        },
      };
    }
    case "MOVE_TASK": {
      const { taskId, toColumnId, beforeTaskId } = action.payload;
      const task = state.board.tasks[taskId];
      const toColumn = state.board.columns.find((col) => col.id === toColumnId);

      // Invalid drop: the task or the column does not exist.
      if (!task || !toColumn) return state;

      const fromColumn = state.board.columns.find((col) =>
        col.taskIds.includes(taskId),
      );
      if (!fromColumn) return state;

      // Dropped onto itself, so it stays in the same place.
      if (beforeTaskId === taskId) return state;

      const withoutTask = fromColumn.taskIds.filter((id) => id !== taskId);
      const targetIds =
        fromColumn.id === toColumn.id
          ? withoutTask
          : toColumn.taskIds.filter((id) => id !== taskId);

      // Drop on a card: put the task just before that card.
      // Drop on the column: put the task at the end.
      let insertAt = targetIds.length;
      if (beforeTaskId) {
        const index = targetIds.indexOf(beforeTaskId);
        if (index !== -1) insertAt = index;
      }

      const nextIds = [
        ...targetIds.slice(0, insertAt),
        taskId,
        ...targetIds.slice(insertAt),
      ];

      // Same column and same order means it was dropped into its current place.
      if (
        fromColumn.id === toColumn.id &&
        nextIds.join() === fromColumn.taskIds.join()
      ) {
        return state;
      }

      return {
        ...state,
        board: {
          ...state.board,
          tasks: {
            ...state.board.tasks,
            // The task's status follows the column it was dropped into.
            [taskId]: { ...task, status: toColumn.id },
          },
          columns: state.board.columns.map((col) => {
            if (col.id === fromColumn.id && col.id === toColumn.id) {
              return { ...col, taskIds: nextIds };
            }
            if (col.id === fromColumn.id) {
              return { ...col, taskIds: withoutTask };
            }
            if (col.id === toColumn.id) {
              return { ...col, taskIds: nextIds };
            }
            return col;
          }),
        },
      };
    }
    case "UPDATE_TASK": {
      const { id, title, description, priority, status, dueDate, labels = [] } =
        action.payload;
      const existing = state.board.tasks[id];

      // Nothing to update if this task was already deleted.
      if (!existing) return state;

      // Keep the task in its current column unless a real column id was sent.
      const nextStatus = status || existing.status;
      const columnExists = state.board.columns.some(
        (col) => col.id === nextStatus,
      );
      const savedStatus = columnExists ? nextStatus : existing.status;

      // New object for this one task. Every other task keeps its old object.
      const updatedTask = {
        ...existing,
        id: existing.id, // ids stay stable
        title,
        description,
        priority,
        status: savedStatus,
        dueDate,
        labels,
      };

      // If the status changed, move the id from the old column to the new one.
      let columns = state.board.columns;
      if (savedStatus !== existing.status) {
        columns = columns.map((col) => {
          if (col.id === existing.status) {
            return {
              ...col,
              taskIds: col.taskIds.filter((taskId) => taskId !== id),
            };
          }
          if (col.id === savedStatus) {
            return { ...col, taskIds: [...col.taskIds, id] };
          }
          return col;
        });
      }

      return {
        ...state,
        board: {
          ...state.board,
          tasks: { ...state.board.tasks, [id]: updatedTask },
          columns,
        },
      };
    }
    // ------- filter actions -------
    case "SET_FILTER":
      return {
        ...state,
        filters: { ...state.filters, ...action.payload },
      };

    case "TOGGLE_FILTER_VALUE": {
      const { key, value } = action.payload; // key = "priority" | "status" | "labels"
      const current = state.filters[key];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return {
        ...state,
        filters: { ...state.filters, [key]: next },
      };
    }
    case "RESET_FILTERS":
      return { ...state, filters: initialFilters };
    default:
      return state;
  }
}
function filterBoard(board, filters) {
  const {
    search = "",
    priority = [],
    status = [],
    labels = [],
    dueDate = null,
  } = filters;

  // A task must pass EVERY filter below to be shown, so the filters work together.
  const matches = (task) => {
    // 1. Search by title. trim() so a search of just spaces does not hide everything.
    const q = search.trim().toLowerCase();
    if (q && !(task.title ?? "").toLowerCase().includes(q)) return false;

    // 2. Priority (empty array = no filter)
    if (priority.length && !priority.includes(task.priority)) return false;

    // 3. Status (empty array = no filter)
    if (status.length && !status.includes(task.status)) return false;

    // 4. Labels — match if task has ANY of the selected labels
    //    (change to `.every` if you want ALL)
    //    `?? []` because a task may have no labels.
    const taskLabels = task.labels ?? [];
    if (labels.length && !labels.some((l) => taskLabels.includes(l)))
      return false;

    // 5. Due date (exact match). A task with no due date never matches a chosen date.
    if (dueDate && task.dueDate !== dueDate) return false;

    return true;
  };

  // Filter tasks map, keep only matching ones
  const filteredTasks = Object.fromEntries(
    Object.entries(board.tasks).filter(([, task]) => matches(task)),
  );

  // Rebuild column taskIds so they only reference surviving tasks
  const columns = board.columns.map((col) => ({
    ...col,
    taskIds: col.taskIds.filter((id) => filteredTasks[id]),
  }));

  return { columns, tasks: filteredTasks };
}

const KanbanBoard = () => {
  const [state, dispatch] = useReducer(reducer, initialState, (start) => ({
    ...start,
    board: loadBoard(),
  }));
  const [dragOverColumn, setDragOverColumn] = useState("");
  const [dropBeforeId, setDropBeforeId] = useState(null);

  // Save the board whenever it changes, so a refresh brings it back.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.board));
  }, [state.board]);
  const { board, filters } = state;
  const [isOpen, setIsOpen] = useState({
    open: false,
    column: "",
    editing:false
  });
  // Only recompute when board or filters change
  const visibleBoard = useMemo(
    () => filterBoard(state.board, state.filters),
    [state.board, state.filters],
  );

  // The filter checkboxes are built from the FULL board (not the filtered one),
  // otherwise a label would disappear from the list as soon as it is filtered out.
  const labelOptions = useMemo(() => {
    const allLabels = Object.values(board.tasks).flatMap(
      (task) => task.labels ?? [],
    );
    // Keep a selected label in the list even after its last task is deleted,
    // so the user can still untick it.
    return [...new Set([...allLabels, ...filters.labels])].map((label) => ({
      value: label,
      label,
    }));
  }, [board.tasks, filters.labels]);
  const statusOptions = board.columns.map((column) => ({
    value: column.id,
    label: column.label,
  }));

  const visibleTaskCount = Object.keys(visibleBoard.tasks).length;

  return (
    <>
      <FilterOptions
        filters={filters}
        dispatch={dispatch}
        labelOptions={labelOptions}
        statusOptions={statusOptions}
      />
      {visibleTaskCount === 0 && (
        <p className="board_empty">No tasks match your filters.</p>
      )}
      <div className="container">
        {visibleBoard.columns.map((column) => {
          // A column only stores task ids, so look up the full task for each id.
          // Use the filtered tasks, so the cards always match the filters.
          const tasks = column.taskIds.map(
            (taskId) => visibleBoard.tasks[taskId],
          );

          return (
            <div
              key={column.id}
              className={dragOverColumn === column.id ? "column-drop" : ""}
              onDragOver={(e) => {
                // preventDefault is required, otherwise the browser will not allow a drop.
                e.preventDefault();
                setDragOverColumn(column.id);
              }}
              onDragLeave={() => setDragOverColumn("")}
              onDrop={(e) => {
                e.preventDefault();
                const taskId = e.dataTransfer.getData("text/plain");
                dispatch({
                  type: "MOVE_TASK",
                  payload: { taskId, toColumnId: column.id, beforeTaskId: null },
                });
                setDragOverColumn("");
                setDropBeforeId(null);
              }}
            >
              <BoardHeader
                className={column.id}
                columnId={column.id}
                label={column.label}
                count={tasks.length}
                setIsOpen={setIsOpen}
              />
              {/* Always render the column body, so a task can be dropped into an empty column. */}
              <BoardColumn
                tasks={tasks}
                statusLabel={column.label}
                columnId={column.id}
                setIsOpen={setIsOpen}
                dispatch={dispatch}
                dropBeforeId={dropBeforeId}
                setDropBeforeId={setDropBeforeId}
                setDragOverColumn={setDragOverColumn}
              />
            </div>
          );
        })}
      </div>{" "}
      {/* The modal is only mounted while it is open. Every time it opens it starts
          with an empty form, instead of remembering what was typed last time. */}
      {isOpen.open && (
        <Modal
          isOpen={isOpen}
          onClose={() => setIsOpen({ open: false, column: ""  , editing:false})}
          title="Add a task"
          state={state}
          dispatch={dispatch}
        ></Modal>
      )}
    </>
  );
};
const FilterOptions = ({ filters, dispatch, labelOptions, statusOptions }) => {
  return (
    <div className="priority_filter_container">
      <div className="priority_filter">
        <div className="filter_search">
          <input
            type="text"
            placeholder="Search.."
            value={filters.search}
            onChange={(e) =>
              dispatch({
                type: "SET_FILTER",
                payload: { search: e.target.value },
              })
            }
          />
        </div>

        <div className="filter_date">
          <label htmlFor="filter-calender">Due date</label>
          <input
            type="date"
            id="filter-calender"
            name="filter-calender"
            value={filters.dueDate ?? ""}
            onChange={(e) =>
              // an empty date (cleared by the user) means "no date filter"
              dispatch({
                type: "SET_FILTER",
                payload: { dueDate: e.target.value || null },
              })
            }
          />
        </div>

        <CheckboxGroup
          title="Filter by Label"
          filterKey="labels"
          options={labelOptions}
          selected={filters.labels}
          dispatch={dispatch}
        />
        <CheckboxGroup
          title="Filter by Priority"
          filterKey="priority"
          options={PRIORITY_OPTIONS}
          selected={filters.priority}
          dispatch={dispatch}
        />
        <CheckboxGroup
          title="Filter by Status"
          filterKey="status"
          options={statusOptions}
          selected={filters.status}
          dispatch={dispatch}
        />

        <button
          type="button"
          onClick={() => dispatch({ type: "RESET_FILTERS" })}
        >
          Clear filters
        </button>
      </div>
    </div>
  );
};

// A list of checkboxes. Ticking one adds its value to filters[filterKey];
// ticking it again removes it. Several can be ticked at the same time.
const CheckboxGroup = ({ title, filterKey, options, selected, dispatch }) => (
  <div className="filter_group">
    <span className="filter_title">{title}</span>
    <div className="filter_checks">
      {options.map((option) => (
        <label key={option.value} className="check_item">
          <input
            type="checkbox"
            checked={selected.includes(option.value)}
            onChange={() =>
              dispatch({
                type: "TOGGLE_FILTER_VALUE",
                payload: { key: filterKey, value: option.value },
              })
            }
          />
          {option.label}
        </label>
      ))}
    </div>
  </div>
);
// Shows one card for every task in the column.
const BoardColumn = ({
  tasks,
  statusLabel,
  columnId,
  setIsOpen,
  dispatch,
  dropBeforeId,
  setDropBeforeId,
  setDragOverColumn,
}) => {
  return (
    <div className="board">
      {tasks.length === 0 && <p className="column-empty">Drop tasks here</p>}
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          statusLabel={statusLabel}
          columnId={columnId}
          setIsOpen={setIsOpen}
          dispatch={dispatch}
          dropBeforeId={dropBeforeId}
          setDropBeforeId={setDropBeforeId}
          setDragOverColumn={setDragOverColumn}
        />
      ))}
    </div>
  );
};

// Shows one task. A task may have no due date, so that part is optional.
const TaskCard = ({
  task,
  statusLabel,
  columnId,
  setIsOpen,
  dispatch,
  dropBeforeId,
  setDropBeforeId,
  setDragOverColumn,
}) => {
  return (
    <div
      className={
        dropBeforeId === task.id ? "task_card drop-before" : "task_card"
      }
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDropBeforeId(task.id);
        setDragOverColumn(columnId);
      }}
      onDrop={(e) => {
        e.preventDefault();
        // Stop the column drop, which would otherwise move the task to the end.
        e.stopPropagation();
        const taskId = e.dataTransfer.getData("text/plain");
        dispatch({
          type: "MOVE_TASK",
          payload: { taskId, toColumnId: columnId, beforeTaskId: task.id },
        });
        setDropBeforeId(null);
        setDragOverColumn("");
      }}
    >
      <div className="task_actions">
        <button
          type="button"
          className="edit-btn"
          onClick={() =>
            // Keep the task's column so the modal title and status stay correct.
            setIsOpen({
              open: true,
              column: task.status,
              taskId: task.id,
              editing: true,
            })
          }
        >
          Edit
        </button>
        <button
          type="button"
          className="delete-btn"
          onClick={() => {
            if (window.confirm("Delete this task?")) {
              dispatch({ type: "DELETE_TASK", payload: { id: task.id } });
            }
          }}
        >
          Delete
        </button>
      </div>
      <div className="task_first">
        <span>{task.title}</span>
       
        {task.labels.map((label) => (
          <div className="task_label" key={label}>
            <span>{label}</span>
           
          </div>
        ))}
      </div>
       
      <div className="task_second">
        <span className="task_status">{statusLabel}</span>
        {task.dueDate ? (
          <span>Due: {formatDate(task.dueDate)}</span>
        ) : (
          <span>No due date</span>
        )}
        <div className="task_priority">
          <span>{task.priority}</span>
        </div>
      </div>
    </div>
  );
};

// "2026-12-01" -> "01/12/2026". Split the text instead of using new Date(),
// because new Date() can show the previous day in some time zones.
const formatDate = (dateText) => {
  const [year, month, day] = dateText.split("-");
  return `${day}/${month}/${year}`;
};
const TaskForm = () => {
  return <div>TaskForm</div>;
};

const BoardHeader = ({ className, columnId, label, count, setIsOpen }) => (
  <div className={`board_column ${className}`}>
    <div className="column_container">
      <div>
        <span>
          {label} ({count})
        </span>
      </div>
      <div>
        <button
          onClick={() =>
            // Save the column ID (not the label): the task's `status` must be an id like "todo".
            setIsOpen({ open: true, column: columnId, editing: false, taskId: "" })
          }
        >
          +
        </button>
      </div>
    </div>
  </div>
);

function Modal({ isOpen, onClose, title, children ,state,dispatch }) {
  const [formValue, setFormValue] = useState({});
  const [errors, setErrors] = useState({});
  const handleFieldChange = (field, value) => {
    const updatedValue = { ...formValue, [field]: value };
    setFormValue(updatedValue);
  };

  const validate = () => {
    // Due date is optional, so a task can be saved without one.
    const requiredFields = ["title", "description", "label", "priority"];
    const newErr = {};

    requiredFields.forEach((field) => {
      if (!formValue[field] || String(formValue[field]).trim() === "") {
        newErr[field] = `${field.replace("_", " ")} is required`;
      } else {
        newErr[field] = "";
      }
    });
    setErrors(newErr);
    return Object.values(newErr).every((err) => !err);
  };

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen?.open) document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen?.open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

  
    if (isOpen?.editing) {
      dispatch({
        type: "UPDATE_TASK", payload: {
          id: isOpen?.taskId, // unique id for every new task
          title: formValue.title.trim(),
          description: formValue.description.trim(),
          priority: formValue.priority,
          // Keep the task's own status. The form has no status field, so editing
          // must not move the task or clear its column.
          status: state.board.tasks[isOpen.taskId]?.status ?? isOpen.column,
          dueDate: formValue.due_date || "", // empty means the task has no due date
          labels: [formValue.label],
        }
      });
    } else {
        // Turn the form fields into the shape the reducer and the board use:
    //  - the form calls it `due_date`, tasks call it `dueDate`
    //  - the form has ONE `label`, tasks keep a `labels` list
    //  - status is the id of the column whose "+" button was clicked
     dispatch({
      
      type: "ADD_TASK",
      payload: {
        id: `task-${crypto.randomUUID()}`, // unique id for every new task
        title: formValue.title.trim(),
        description: formValue.description.trim(),
        priority: formValue.priority,
        status: isOpen.column,
        dueDate: formValue.due_date || "", // empty means the task has no due date
        labels: [formValue.label],
      },
    }); 
    }
    
    onClose(); // close the modal; it is unmounted, so the form is cleared
  };
  useEffect(() => {
    if (isOpen?.taskId) {
      const { title, status, dueDate, priority, description, labels } = state?.board?.tasks[isOpen?.taskId]
      console.log("task", state?.board?.tasks[isOpen?.taskId])
      setFormValue((prev) => ({
        ...prev,
        title,
        status,
        due_date: dueDate,
        priority,
        description,
        label: labels?.[0] ?? ""
      }))


    };
  }, [isOpen?.taskId])

  // Show the column's name (e.g. "TO DO") in the title, not its id ("todo").
  const columnName =
    state.board.columns.find((col) => col.id === isOpen.column)?.label ?? "";

  if (!isOpen?.open) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()} // prevent overlay click
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-header">
          <h2 id="modal-title">
            {isOpen?.editing ? "Update Task" : "Add a task"}
            {columnName ? ` : ${columnName}` : ""}
          </h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>
        {/* title: "Login api Implementation",
            description: "Implement authentication UI",
            priority: "low",
            status: "todo",
            dueDate: "2026-12-01",
            labels: ["Backend"], */}
        <div className="modal-body">
          <form onSubmit={handleFormSubmit}>
            <div className="modal-container">
              <div className="modal-input-fields">
                <input
                  type="text"
                  placeholder="Enter a Title"
                  value={formValue?.title ?? ""}
                  onChange={(e) => handleFieldChange("title", e.target.value)}
                />
                {errors?.title && (
                  <span className="errors">{errors.title}</span>
                )}
                <input
                  type="text"
                  placeholder="Enter a Description"
                  value={formValue?.description ?? ""}
                  onChange={(e) =>
                    handleFieldChange("description", e.target.value)
                  }
                />
                {errors?.description && (
                  <span className="errors">{errors.description}</span>
                )}
                <input
                  type="date"
                  placeholder="Add a due date"
                   value={formValue?.due_date ?? ""}
                  onChange={(e) =>
                    // keep the date as the input gives it ("2026-12-01"); formatDate()
                    // is only for showing it on the card
                   
                    handleFieldChange("due_date", e.target.value)
                  }
                />
                {errors?.due_date && (
                  <span className="errors">{errors.due_date}</span>
                )}
              </div>
              <div className="modal_lable">
                <select
                  name="labels"
                  id="labels"
                  value={formValue?.label ?? ""}
                  onChange={(e) => handleFieldChange("label", e.target.value)}
                >
                  <option value="">Select a label </option>
                  {LABEL_OPTIONS?.map((option, index) => (
                    <option value={option.value} key={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors?.label && (
                  <span className="errors">{errors.label}</span>
                )}
                <select
                  name="priority"
                  id="priority"
                  value={formValue?.priority ?? ""}
                  onChange={(e) =>
                    handleFieldChange("priority", e.target.value)
                  }
                >
                  <option value="">Select Priority</option>
                  {PRIORITY_OPTIONS?.map((option) => (
                    <option value={option.value} key={option.value}>
                      {option.label}
                    </option>
                  ))}
                  {/* Keep a priority that is not in the list (for example "login")
                      so the select can show the task's current value while editing. */}
                  {formValue?.priority &&
                    !PRIORITY_OPTIONS.some(
                      (option) => option.value === formValue.priority,
                    ) && (
                      <option value={formValue.priority}>
                        {formValue.priority}
                      </option>
                    )}
                </select>
                {errors?.priority && (
                  <span className="errors">{errors.priority}</span>
                )}
              </div>
            </div>
            <div className="modal_btn">
              <button type="submit">{isOpen?.editing ?"Update":"Add"}</button>{" "}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default KanbanBoard;
