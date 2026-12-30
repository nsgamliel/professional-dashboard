import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate, RouterProvider, useParams } from "react-router";
import { queryClient } from "./api";
import { Shell } from "./components/Shell";
import "./index.css";
import { AllProjects } from "./pages/AllProjects";
import { ApplicationForm } from "./pages/ApplicationForm";
import { ApplicationPanel } from "./pages/ApplicationPanel";
import { ApplicationsLayout, ClosedApplications, OpenApplications } from "./pages/Applications";
import { ComingSoon } from "./pages/ComingSoon";
import { FeaturePanel } from "./pages/FeaturePanel";
import { HomeLayout, Today, Tomorrow } from "./pages/Home";
import { JobSearches } from "./pages/JobSearches";
import { Board, ProjectPage } from "./pages/ProjectPage";
import { Activity, InYourCourt, PickSomething, ProjectsLayout } from "./pages/ProjectsViews";
import { Plan } from "./pages/Plan";
import { Decisions, ProjectHistory } from "./pages/ProjectTabs";

const applicationPanel = { path: ":applicationId", element: <ApplicationPanel /> };
const featurePanel = { path: "features/:featureId", element: <FeaturePanel /> };

function ToBoard() {
  const { projectId, featureId } = useParams();
  return <Navigate to={`/projects/${projectId}/board/features/${featureId}`} replace />;
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <Navigate to="/home/today" replace /> },
      { path: "/home", element: <Navigate to="/home/today" replace /> },
      {
        element: <HomeLayout />,
        children: [
          { path: "/home/today", element: <Today />, children: [featurePanel] },
          { path: "/home/tomorrow", element: <Tomorrow />, children: [featurePanel] },
          { path: "/home/plan", element: <Plan />, children: [featurePanel] },
        ],
      },
      {
        element: <ProjectsLayout />,
        children: [
          { path: "/projects", element: <AllProjects /> },
          { path: "/projects/court", element: <InYourCourt />, children: [featurePanel] },
          { path: "/projects/pick", element: <PickSomething />, children: [featurePanel] },
          { path: "/projects/activity", element: <Activity />, children: [featurePanel] },
        ],
      },
      {
        path: "/projects/:projectId",
        element: <ProjectPage />,
        children: [
          { index: true, element: <Navigate to="board" replace /> },
          { path: "board", element: <Board />, children: [featurePanel] },
          { path: "decisions", element: <Decisions />, children: [featurePanel] },
          { path: "history", element: <ProjectHistory />, children: [featurePanel] },
          // A short address for links from elsewhere.
          { path: "features/:featureId", element: <ToBoard /> },
        ],
      },
      {
        element: <ApplicationsLayout />,
        children: [
          { path: "/applications", element: <Navigate to="/applications/open" replace /> },
          {
            path: "/applications/open",
            element: <OpenApplications />,
            children: [{ path: "new", element: <ApplicationForm /> }, applicationPanel],
          },
          {
            path: "/applications/closed",
            element: <ClosedApplications />,
            children: [applicationPanel],
          },
          { path: "/applications/searches", element: <JobSearches /> },
        ],
      },
      {
        path: "/leetcode",
        element: (
          <ComingSoon
            title="LeetCode"
            about="Problems, notes and your review schedule will be here."
          />
        ),
      },
      {
        path: "/networking",
        element: <ComingSoon title="Networking" about="Contacts and conversations will be here." />,
      },
      { path: "*", element: <Navigate to="/home/today" replace /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
