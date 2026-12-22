export interface CoreRequest {
  values: number[];
}

export interface CoreResponse {
  status: "placeholder";
  values: number[];
}

export function placeholder(request: CoreRequest): CoreResponse {
  return { status: "placeholder", values: [...request.values] };
}
