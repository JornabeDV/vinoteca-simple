"use client";

import { useState, useMemo, useCallback } from "react";

export type SortDirection = "asc" | "desc";

export interface SortState {
  key: string;
  direction: SortDirection;
}

export interface UseDataTableOptions<T> {
  data: T[];
  itemsPerPage?: number;
  initialPage?: number;
  sortFn?: (a: T, b: T, sort: SortState) => number;
  searchFn?: (item: T, query: string) => boolean;
}

export function useDataTable<T>(options: UseDataTableOptions<T>) {
  const { data, itemsPerPage = 10, initialPage = 1, sortFn, searchFn } = options;

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [sort, setSort] = useState<SortState | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSort = useCallback(
    (key: string) => {
      setSort((prev) => {
        if (prev?.key === key) {
          if (prev.direction === "asc") {
            return { key, direction: "desc" };
          }
          return null; // tercer click quita el sort
        }
        return { key, direction: "asc" };
      });
      setCurrentPage(1);
    },
    []
  );

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
  }, []);

  const filteredAndSortedData = useMemo(() => {
    let result = [...data];

    if (searchQuery && searchFn) {
      result = result.filter((item) => searchFn(item, searchQuery));
    }

    if (sort && sortFn) {
      result = result.sort((a, b) => sortFn(a, b, sort));
    }

    return result;
  }, [data, searchQuery, sort, searchFn, sortFn]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedData.length / itemsPerPage));

  // Si la página pedida ya no existe (p. ej. se archivaron productos), mostrar la última
  const page = Math.min(currentPage, totalPages);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * itemsPerPage;
    return filteredAndSortedData.slice(start, start + itemsPerPage);
  }, [filteredAndSortedData, page, itemsPerPage]);

  return {
    data: paginatedData,
    allData: filteredAndSortedData,
    currentPage: page,
    totalPages,
    totalItems: filteredAndSortedData.length,
    sort,
    searchQuery,
    setCurrentPage,
    handleSort,
    handleSearch,
  };
}
