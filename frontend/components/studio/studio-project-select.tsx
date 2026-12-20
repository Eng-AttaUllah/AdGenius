"use client";

import { Field, Select } from "@/components/ui";
import type { ProjectSummary } from "@/types";

export function StudioProjectSelect({
  projects,
  value,
  onChange,
  disabled = false,
  label = "Business profile",
  hint,
  id = "studio-project",
}: {
  projects: ProjectSummary[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
  id?: string;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || projects.length === 0}
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.business_name || project.name}
            {project.category ? ` · ${project.category}` : ""}
          </option>
        ))}
      </Select>
    </Field>
  );
}
