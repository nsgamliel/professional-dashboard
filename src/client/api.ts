import {
  MutationCache,
  type Query,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import type {
  ActivityEvent,
  ApplicationDetail,
  ApplicationInput,
  ApplicationPatch,
  ApplicationSummary,
  Decision,
  DecisionInput,
  FeatureDetail,
  FeatureInput,
  FeaturePatch,
  FeatureSummary,
  HitList,
  JobDetails,
  JobSearch,
  JobSearchInput,
  JobSearchPatch,
  JobSearchSummary,
  ListItem,
  ListItemInput,
  ListItemPatch,
  ListOrderInput,
  Project,
  ProjectDetail,
  ProjectInput,
  ProjectPatch,
  RespondInput,
} from "../shared/model";
import { dayOf } from "../shared/hitList";
import { showError } from "./components/Toast";

/** The login ran out, or you signed out on another device. */
class SignedOut extends Error {}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the dashboard. Check that it's still running.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const problem =
      (data as { error?: string } | null)?.error ?? `The server answered ${res.status}.`;
    throw res.status === 401 ? new SignedOut(problem) : new Error(problem);
  }
  return data as T;
}

const CHECK_EVERY = 4000;

export const queryClient = new QueryClient({
  // Data is loaded again when something changes (see useWatchForChanges), or if loading it failed.
  // "always" because the server can be on this computer, reachable without Wi-Fi.
  defaultOptions: {
    queries: {
      refetchInterval: (query) => (query.state.status === "error" ? CHECK_EVERY : false),
      retry: 1,
      networkMode: "always",
    },
    mutations: { networkMode: "always" },
  },
  mutationCache: new MutationCache({ onError: (error) => showError(error.message) }),
});

const useLatestChange = () =>
  useQuery({
    queryKey: ["latest-change"],
    queryFn: () => request<number>("/latest-change"),
    refetchInterval: CHECK_EVERY,
  });

/**
 * Claude can change things at any moment. This asks only for the number of the newest change, and
 * loads what's on the page again when that number is different.
 */
export function useWatchForChanges() {
  const client = useQueryClient();
  const { data: latest } = useLatestChange();
  useEffect(() => {
    if (latest === undefined) return;
    const filters = { predicate: (q: Query) => q.queryKey[0] !== "latest-change" };
    // A first load already on its way may have read the data before this change. Without
    // cancelling, its answer would be taken as up to date.
    void client.cancelQueries(filters).then(() => client.invalidateQueries(filters));
  }, [client, latest]);
}

/** Why nothing can be saved right now, if so. */
export function useProblem() {
  const { error, failureReason, errorUpdatedAt, dataUpdatedAt } = useLatestChange();
  // Compares times because isError turns off briefly during each new attempt.
  if (errorUpdatedAt <= dataUpdatedAt) return null;
  return (error ?? failureReason) instanceof SignedOut ? "signed out" : "unreachable";
}

/** The live site has a login. The copy on this computer doesn't. */
export const useHasLogin = () =>
  useQuery({
    queryKey: ["session"],
    queryFn: () => request<{ hasLogin: boolean }>("/session"),
  }).data?.hasLogin ?? false;

export const useProjects = () =>
  useQuery({ queryKey: ["projects"], queryFn: () => request<Project[]>("/projects") });
export const useProject = (id: number) =>
  useQuery({
    queryKey: ["projects", id],
    queryFn: () => request<ProjectDetail>(`/projects/${id}`),
  });
export const useFeatures = () =>
  useQuery({ queryKey: ["features"], queryFn: () => request<FeatureSummary[]>("/features") });
export const useFeature = (id: number) =>
  useQuery({
    queryKey: ["features", id],
    queryFn: () => request<FeatureDetail>(`/features/${id}`),
  });

export const useActivity = (projectId?: number) =>
  useQuery({
    queryKey: ["activity", projectId],
    queryFn: () =>
      request<ActivityEvent[]>(projectId ? `/activity?project=${projectId}` : "/activity"),
  });

export const useHitList = (today: string) =>
  useQuery({
    queryKey: ["list", today],
    queryFn: () => request<HitList>(`/list?today=${today}`),
  });

export const useOpenApplications = () =>
  useQuery({
    queryKey: ["applications", "open"],
    queryFn: () => request<ApplicationSummary[]>("/applications"),
  });
/** Closed or archived. */
export const useFinishedApplications = () =>
  useQuery({
    queryKey: ["applications", "finished"],
    queryFn: () => request<ApplicationSummary[]>("/applications/finished"),
  });
export const useApplication = (id: number) =>
  useQuery({
    queryKey: ["applications", id],
    queryFn: () => request<ApplicationDetail>(`/applications/${id}`),
  });

/** The active one comes first. */
export const useJobSearches = () =>
  useQuery({
    queryKey: ["job-searches"],
    queryFn: () => request<JobSearchSummary[]>("/job-searches"),
  });

/** Any change can affect several views, so all of them refresh afterwards. */
function useChange<Input, Output>(change: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => client.invalidateQueries() });
}

export const useCreateProject = () =>
  useChange((input: ProjectInput) => request<Project>("/projects", "POST", input));
export const useUpdateProject = (id: number) =>
  useChange((patch: ProjectPatch) => request<Project>(`/projects/${id}`, "PATCH", patch));
export const useCreateFeature = (projectId: number) =>
  useChange((input: FeatureInput) =>
    request<FeatureDetail>(`/projects/${projectId}/features`, "POST", input),
  );
export const useUpdateFeature = (id: number) =>
  useChange((patch: FeaturePatch) => request<FeatureDetail>(`/features/${id}`, "PATCH", patch));
export const useRespond = (id: number) =>
  useChange((input: RespondInput) =>
    request<FeatureDetail>(`/features/${id}/respond`, "POST", input),
  );
export const useAddNote = (id: number) =>
  useChange((body: string) => request<FeatureDetail>(`/features/${id}/notes`, "POST", { body }));
export const useAddChecklistItem = (id: number) =>
  useChange((text: string) =>
    request<FeatureDetail>(`/features/${id}/checklist`, "POST", { text }),
  );
export const useUpdateChecklistItem = () =>
  useChange(({ id, ...patch }: { id: number; done?: boolean; text?: string }) =>
    request<FeatureDetail>(`/checklist/${id}`, "PATCH", patch),
  );
export const useRemoveChecklistItem = () =>
  useChange((id: number) => request<FeatureDetail>(`/checklist/${id}`, "DELETE"));
export const useLinkDecision = (featureId: number) =>
  useChange((number: number) =>
    request<FeatureDetail>(`/features/${featureId}/decisions/${number}`, "PUT"),
  );
export const useRecordDecision = (projectId: number) =>
  useChange((input: DecisionInput) =>
    request<Decision>(`/projects/${projectId}/decisions`, "POST", input),
  );
export const useAddListItem = () =>
  useChange((input: ListItemInput) => request<ListItem>("/list", "POST", input));
export const useUpdateListItem = () =>
  useChange(({ id, ...patch }: ListItemPatch & { id: number }) =>
    request<ListItem>(`/list/${id}?today=${dayOf(new Date())}`, "PATCH", patch),
  );
export const useReorderList = () =>
  useChange((input: ListOrderInput) => request<null>("/list/order", "PUT", input));
/** Changes nothing, so there is nothing to refresh afterwards. */
export const lookUpJob = (url: string) =>
  request<JobDetails>("/applications/look-up", "POST", { url });
export const useCreateApplication = () =>
  useChange((input: ApplicationInput) =>
    request<ApplicationDetail>("/applications", "POST", input),
  );
export const useUpdateApplication = (id: number) =>
  useChange((patch: ApplicationPatch) =>
    request<ApplicationDetail>(`/applications/${id}`, "PATCH", patch),
  );
export const useAddApplicationNote = (id: number) =>
  useChange((body: string) =>
    request<ApplicationDetail>(`/applications/${id}/notes`, "POST", { body }),
  );
export const useStartJobSearch = () =>
  useChange((input: JobSearchInput) => request<JobSearch>("/job-searches", "POST", input));
export const useUpdateJobSearch = () =>
  useChange(({ id, ...patch }: JobSearchPatch & { id: number }) =>
    request<JobSearch>(`/job-searches/${id}`, "PATCH", patch),
  );
