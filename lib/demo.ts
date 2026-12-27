import type { BorrowRequest, Me, Tool } from "./types";

/**
 * Demo mode: same business rules as the Convex backend, in-memory, so the
 * app is fully explorable without Clerk/Convex keys. Rules mirrored:
 * no self-borrow, owner/admin-only decisions, borrower cannot self-approve,
 * admin-only trusted-lender + all-loans, duplicate pending guard.
 */
export interface DemoState {
  users: Me[]; tools: Tool[]; requests: BorrowRequest[]; currentUserId: string;
}
const DAY = 86400000;
export function seedDemo(): DemoState {
  const users: Me[] = [
    { id: "u-sabbir", name: "Sabbir (you)", email: "sabbir@example.com", role: "user", trustedLender: true },
    { id: "u-rahim", name: "Rahim Uddin", email: "rahim@example.com", role: "user", trustedLender: false },
    { id: "u-admin", name: "Admin — Fatema", email: "admin@example.com", role: "admin", trustedLender: true },
  ];
  const tools: Tool[] = [
    { id: "t1", ownerId: "u-rahim", ownerName: "Rahim Uddin", ownerTrusted: false, title: "Cordless drill driver", description: "18V drill with two batteries and bit set. Great for shelves and flat-pack furniture.", category: "Power tools", condition: "Very good", status: "available" },
    { id: "t2", ownerId: "u-admin", ownerName: "Admin — Fatema", ownerTrusted: true, title: "Extension ladder 6m", description: "Aluminium ladder, reaches second-floor gutters safely.", category: "Outdoor", condition: "Good", status: "available" },
    { id: "t3", ownerId: "u-sabbir", ownerName: "Sabbir (you)", ownerTrusted: true, title: "Pressure washer", description: "140 bar washer with patio head. Bring your own hose connector.", category: "Cleaning", condition: "Very good", status: "available" },
    { id: "t4", ownerId: "u-rahim", ownerName: "Rahim Uddin", ownerTrusted: false, title: "Folding tables x2 + chairs", description: "Perfect for rooftop dawat or community events. Seats 12.", category: "Events", condition: "Good", status: "on_loan" },
    { id: "t5", ownerId: "u-admin", ownerName: "Admin — Fatema", ownerTrusted: true, title: "Garden tool set", description: "Spade, fork, pruning shears and watering can in one crate.", category: "Garden", condition: "Well loved", status: "available" },
    { id: "t6", ownerId: "u-sabbir", ownerName: "Sabbir (you)", ownerTrusted: true, title: "Stand mixer", description: "5L bowl, whisk and dough hook. Eid baking approved.", category: "Kitchen", condition: "Excellent", status: "available" },
  ];
  const requests: BorrowRequest[] = [
    { id: "r1", toolId: "t4", toolTitle: "Folding tables x2 + chairs", borrowerId: "u-sabbir", borrowerName: "Sabbir (you)", ownerId: "u-rahim", ownerName: "Rahim Uddin", message: "For a family get-together this weekend.", status: "approved", dueDate: Date.now() - 2 * DAY, overdue: true },
    { id: "r2", toolId: "t3", toolTitle: "Pressure washer", borrowerId: "u-rahim", borrowerName: "Rahim Uddin", ownerId: "u-sabbir", ownerName: "Sabbir (you)", message: "Need to clean the courtyard before guests arrive.", status: "pending", dueDate: Date.now() + 3 * DAY, overdue: false },
  ];
  return { users, tools, requests, currentUserId: "u-sabbir" };
}
