"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SearchInputProps
  extends Omit<React.ComponentProps<"input">, "value" | "defaultValue" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Clases del contenedor (ancho, flex, etc.) */
  className?: string;
  /** Clases del input (alto, tamaño de texto, padding izquierdo) */
  inputClassName?: string;
  iconClassName?: string;
}

export function SearchInput({
  value,
  onValueChange,
  className,
  inputClassName,
  iconClassName,
  ...props
}: SearchInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [hasValue, setHasValue] = React.useState(value !== "");

  // El input no es controlado: si React reescribe el valor mientras el teclado
  // de Android compone texto, el cursor salta al inicio y se escribe al revés.
  // Solo se sincroniza cuando el valor cambia desde afuera (p. ej. limpiar filtros).
  React.useEffect(() => {
    const input = inputRef.current;
    if (input && input.value !== value) {
      input.value = value;
      setHasValue(value !== "");
    }
  }, [value]);

  const handleClear = () => {
    const input = inputRef.current;
    if (input) {
      input.value = "";
      input.focus();
    }
    setHasValue(false);
    onValueChange("");
  };

  return (
    <div className={cn("relative", className)}>
      <Search
        className={cn(
          "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground",
          iconClassName
        )}
      />
      <Input
        ref={inputRef}
        type="text"
        defaultValue={value}
        onChange={(e) => {
          setHasValue(e.target.value !== "");
          onValueChange(e.target.value);
        }}
        className={cn("pl-9 pr-10", inputClassName)}
        {...props}
      />
      {hasValue && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Borrar búsqueda"
          className="absolute right-0 top-0 flex h-full w-10 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
