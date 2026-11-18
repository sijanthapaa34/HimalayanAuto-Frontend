export interface PagedList<T> {
  content?: T[];
  items?: T[];
  page?: number;
  size?: number;
  totalElements?: number;
  totalItems?: number;
  total?: number;
  totalPages?: number;
}

export function pageItems<T>(result?: PagedList<T>): T[] {
  return result?.content ?? result?.items ?? [];
}

export function pageTotal<T>(result?: PagedList<T>): number {
  return result?.totalElements ?? result?.totalItems ?? result?.total ?? pageItems(result).length;
}
