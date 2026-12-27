export type Role = "admin" | "user";
export interface Me { id: string; name: string; email: string; role: Role; trustedLender: boolean }
export interface Tool {
  id: string; ownerId: string; ownerName: string; ownerTrusted: boolean;
  title: string; description: string; category: string; condition: string;
  status: "available" | "on_loan" | "removed";
}
export interface BorrowRequest {
  id: string; toolId: string; toolTitle: string; borrowerId: string; borrowerName: string;
  ownerId: string; ownerName: string; message: string;
  status: "pending" | "approved" | "declined" | "returned";
  dueDate: number; overdue: boolean;
}
export interface LendLoopData {
  me: Me | null;
  tools: Tool[];
  myTools: Tool[];
  myRequests: BorrowRequest[];
  incoming: BorrowRequest[];
  allLoans: BorrowRequest[];
  users: Me[];
  demo: boolean;
}
export interface LendLoopActions {
  createTool: (t: { title: string; description: string; category: string; condition: string }) => Promise<void>;
  removeTool: (id: string) => Promise<void>;
  createRequest: (toolId: string, message: string, days: number) => Promise<void>;
  decide: (id: string, decision: "approved" | "declined") => Promise<void>;
  markReturned: (id: string) => Promise<void>;
  setTrusted: (userId: string, trusted: boolean) => Promise<void>;
  switchDemoUser?: (id: string) => void;
}
export const CATEGORIES = ["All", "Power tools", "Garden", "Kitchen", "Cleaning", "Outdoor", "Events", "Other"];
