"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/AuthContext";
import { userService, UserFilters } from "@/services/userService";
import { User, hasPermission, DEFAULT_PERMISSIONS, Role } from "@/types";
import { DataTable } from "@/components/ui/data-table";
import { createUserColumns } from "@/components/users/UserColumns";
import { UserForm } from "@/components/users/UserForm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { 
  Loader2, 
  Users, 
  UserCheck, 
  Shield, 
  ShieldCheck,
  TrendingUp
} from "lucide-react";

interface UserStats {
  total: number;
  active: number;
  inactive: number;
  verified: number;
  unverified: number;
  adminCount: number;
  moderatorCount: number;
  userCount: number;
  todayRegistrations: number;
  weeklyRegistrations: number;
  monthlyRegistrations: number;
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  
  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [relatedUserData, setRelatedUserData] = useState<{
    addresses: unknown[];
    orders: unknown[];
    notifications: unknown[];
    signin: unknown[];
  } | null>(null);
  const [relatedUserLoading, setRelatedUserLoading] = useState(false);
  
  // Filter and pagination
  const [filters, setFilters] = useState<UserFilters>({
    page: 1,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  // Load users and stats
  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await userService.getUsers(filters);
      
      if (response.success && response.data) {
        setUsers(Array.isArray(response.data) ? response.data : [response.data]);
        if (response.meta) {
          setPagination({
            page: response.meta.page || 1,
            limit: response.meta.limit || 10,
            total: response.meta.total || 0,
            totalPages: response.meta.totalPages || 0,
          });
        }
      }
    } catch (error) {
      console.error("Failed to load users:", error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  const loadStats = useCallback(async () => {
    try {
      const response = await userService.getUserStats();
      if (response.success && response.data) {
        setStats(response.data);
      }
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  }, []);

  useEffect(() => {
    loadUsers();
    if (["super_admin", "admin", "moderator"].includes(currentUser?.role || "")) {
      loadStats();
    }
  }, [filters, currentUser?.role, loadUsers, loadStats]);

  // CRUD handlers
  {/*eslint-disable-next-line @typescript-eslint/no-explicit-any*/}
  const handleCreateUser = async (data: any) => {
    try {
      setActionLoading(true);
      const response = await userService.createUser(data);
      
      if (response.success) {
        toast.success("User created successfully");
        setIsCreateModalOpen(false);
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to create user:", error);
      toast.error("Failed to create user");
    } finally {
      setActionLoading(false);
    }
  };
{/*eslint-disable-next-line @typescript-eslint/no-explicit-any*/}
  const handleEditUser = async (data: any) => {
    if (!selectedUser) return;
    
    try {
      setActionLoading(true);
      const response = await userService.updateUser(selectedUser.phone, data);
      
      if (response.success) {
        toast.success("User updated successfully");
        setIsEditModalOpen(false);
        setSelectedUser(null);
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to update user:", error);
      toast.error("Failed to update user");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    
    try {
      setActionLoading(true);
      const response = await userService.deleteUser(selectedUser.phone);
      
      if (response.success) {
        toast.success("User deleted successfully");
        setIsDeleteModalOpen(false);
        setSelectedUser(null);
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to delete user:", error);
      toast.error("Failed to delete user");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleUserStatus = async (user: User) => {
    try {
      const response = await userService.toggleUserStatus(user.phone, !user.isActive);
      
      if (response.success) {
        toast.success(`User ${!user.isActive ? 'activated' : 'deactivated'} successfully`);
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to toggle user status:", error);
      toast.error("Failed to toggle user status");
    }
  };

  const handleVerifyUser = async (user: User) => {
    try {
      const response = await userService.verifyUser(user.phone);
      
      if (response.success) {
        toast.success("User verified successfully");
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to verify user:", error);
      toast.error("Failed to verify user");
    }
  };

  const handleNidVerification = async (user: User, verified: boolean) => {
    try {
      setActionLoading(true);
      const response = await userService.verifyNid(user.phone, verified);

      if (response.success) {
        toast.success(
          verified
            ? "NID verified successfully"
            : "NID verification rejected"
        );
        setSelectedUser({
          ...user,
          nid: { ...(user.nid || {}), verified },
        });
        loadUsers();
      }
    } catch (error) {
      console.error("Failed to update NID verification:", error);
      toast.error("Failed to update NID verification");
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPassword = async (user: User) => {
    try {
      const response = await userService.resetUserPassword(user.phone);
      
      if (response.success) {
        toast.success("Password reset email sent successfully");
      }
    } catch (error) {
      console.error("Failed to reset password:", error);
      toast.error("Failed to reset password");
    }
  };

  // Event handlers
  const handleViewUser = async (user: User) => {
    setSelectedUser(user);
    setIsViewModalOpen(true);
    setRelatedUserData(null);
    setRelatedUserLoading(true);
    try {
      const [addresses, orders, notifications, signin] = await Promise.allSettled([
        userService.getUserAddresses(user.phone),
        userService.getUserOrders(user.phone),
        userService.getUserNotifications(user.phone),
        userService.getUserSigninHistory(user.phone),
      ]);
      setRelatedUserData({
        addresses:
          addresses.status === "fulfilled" && addresses.value?.success
            ? (addresses.value.data as unknown[]) || []
            : [],
        orders:
          orders.status === "fulfilled" && orders.value?.success
            ? (orders.value.data as unknown[]) || []
            : [],
        notifications:
          notifications.status === "fulfilled" && notifications.value?.success
            ? (notifications.value.data as unknown[]) || []
            : [],
        signin:
          signin.status === "fulfilled" && signin.value?.success
            ? (signin.value.data as unknown[]) || []
            : [],
      });
    } finally {
      setRelatedUserLoading(false);
    }
  };

  const handleEditClick = (user: User) => {
    setSelectedUser(user);
    setIsEditModalOpen(true);
  };

  const handleDeleteClick = (user: User) => {
    setSelectedUser(user);
    setIsDeleteModalOpen(true);
  };

  const handleViewPermissions = (user: User) => {
    setSelectedUser(user);
    setIsPermissionsModalOpen(true);
  };

  const handleSearch = (searchTerm: string) => {
    setFilters({ ...filters, search: searchTerm, page: 1 });
  };

  const handlePageChange = (page: number) => {
    setFilters({ ...filters, page });
  };

  const handleLimitChange = (limit: number) => {
    setFilters({ ...filters, limit, page: 1 });
  };

  const handleRefresh = () => {
    loadUsers();
    if (["super_admin", "admin", "moderator"].includes(currentUser?.role || "")) {
      loadStats();
    }
  };

  const handleExport = async () => {
    try {
      toast.info("Exporting users...");
      const blob = await userService.exportUsers(filters);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = 'users.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Users exported successfully");
    } catch (error) {
      console.error("Failed to export users:", error);
      toast.error("Failed to export users");
    }
  };

  // Bulk actions
  const bulkActions = [];
  if (hasPermission(currentUser?.role || "user", "users", "update")) {
    bulkActions.push({
      label: "Activate Selected",
      onClick: (selectedUsers: User[]) => {
        toast.info(`Selected ${selectedUsers.length} users for activation`);
      },
    });
    bulkActions.push({
      label: "Deactivate Selected",
      variant: "outline" as const,
      onClick: (selectedUsers: User[]) => {
        toast.info(`Selected ${selectedUsers.length} users for deactivation`);
      },
    });
  }

  const columns = createUserColumns({
    userRole: currentUser?.role || "user",
    onView: handleViewUser,
    onEdit: handleEditClick,
    onDelete: handleDeleteClick,
    onToggleStatus: handleToggleUserStatus,
    onVerifyUser: handleVerifyUser,
    onResetPassword: handleResetPassword,
    onViewPermissions: handleViewPermissions,
  });

  if (!currentUser) return null;

  return (
    <div className="space-y-6" data-testid="users-page">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold" data-testid="users-title">Users</h1>
          <p className="text-muted-foreground">
            Manage user accounts and permissions
          </p>
        </div>
      </div>

      {/* Stats Cards - Only for admin/moderator */}
      {(["super_admin", "admin", "moderator"].includes(currentUser.role)) && stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Users</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="total-users">{stats.total}</div>
              <p className="text-xs text-muted-foreground">
                <TrendingUp className="inline h-3 w-3 mr-1" />
                {stats.todayRegistrations} registered today
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Users</CardTitle>
              <UserCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600" data-testid="active-users">
                {stats.active}
              </div>
              <p className="text-xs text-muted-foreground">
                {stats.inactive} inactive
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Verified Users</CardTitle>
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary" data-testid="verified-users">
                {stats.verified}
              </div>
              <p className="text-xs text-muted-foreground">
                {stats.unverified} pending verification
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Role Distribution</CardTitle>
              <Shield className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="role-distribution">{stats.adminCount}</div>
              <p className="text-xs text-muted-foreground">
                {stats.moderatorCount} mods, {stats.userCount} users
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Users Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Users</CardTitle>
          <CardDescription>
            Manage user accounts, roles, and permissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={users}
            loading={loading}
            searchPlaceholder="Search users by name, email, or phone..."
            onSearch={handleSearch}
            onRefresh={handleRefresh}
            onExport={handleExport}
            onCreateNew={hasPermission(currentUser.role, "users", "create") ? () => setIsCreateModalOpen(true) : undefined}
            showCreateNew={hasPermission(currentUser.role, "users", "create")}
            createNewLabel="Create User"
            emptyMessage="No users found"
            pagination={{
              page: pagination.page,
              limit: pagination.limit,
              total: pagination.total,
              onPageChange: handlePageChange,
              onLimitChange: handleLimitChange,
            }}
            bulkActions={bulkActions}
          />
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="create-user-modal-title">Create New User</DialogTitle>
            <DialogDescription>
              Add a new user to the system with specified role and permissions
            </DialogDescription>
          </DialogHeader>
          <UserForm
            currentUserRole={currentUser.role}
            onSubmit={handleCreateUser}
            onCancel={() => setIsCreateModalOpen(false)}
            loading={actionLoading}
          />
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="edit-user-modal-title">Edit User</DialogTitle>
            <DialogDescription>
              Update user information and settings
            </DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <UserForm
              user={selectedUser}
              currentUserRole={currentUser.role}
              onSubmit={handleEditUser}
              onCancel={() => {
                setIsEditModalOpen(false);
                setSelectedUser(null);
              }}
              loading={actionLoading}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* View User Modal */}
      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
        <DialogContent className="w-full max-w-2xl">
          <DialogHeader>
            <DialogTitle data-testid="view-user-modal-title">User Details</DialogTitle>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-6">
              <div className="flex items-center space-x-4">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
                  {selectedUser.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are user-provided and can be any host
                    <img
                      src={selectedUser.avatar}
                      alt={selectedUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-semibold">
                      {selectedUser.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-xl font-semibold" data-testid="view-user-name">
                    {selectedUser.name}
                  </h3>
                  <p className="text-muted-foreground" data-testid="view-user-email">
                    {selectedUser.email}
                  </p>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold">Phone</h4>
                  <p data-testid="view-user-phone">{selectedUser.phone}</p>
                </div>
                <div>
                  <h4 className="font-semibold">Email</h4>
                  <p data-testid="view-user-email">{selectedUser.email}</p>
                </div>
                <div>
                  <h4 className="font-semibold">Role</h4>
                  <Badge data-testid="view-user-role">{selectedUser.role}</Badge>
                </div>
                <div>
                  <h4 className="font-semibold">Status</h4>
                  <div className="flex space-x-2">
                    <Badge variant={selectedUser.isActive ? "default" : "secondary"}>
                      {selectedUser.isActive ? "Active" : "Inactive"}
                    </Badge>
                    <Badge variant={selectedUser.isVerified ? "default" : "outline"}>
                      {selectedUser.isVerified ? "Verified" : "Unverified"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold">Last Login</h4>
                  <p data-testid="view-user-last-login">
                    {selectedUser.lastLogin ? new Date(selectedUser.lastLogin).toLocaleString() : "Never"}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold">Created</h4>
                  <p data-testid="view-user-created-at">
                    {selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleString() : "—"}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold">Updated</h4>
                  <p data-testid="view-user-updated-at">
                    {selectedUser.updatedAt ? new Date(selectedUser.updatedAt).toLocaleString() : "—"}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold">Avatar</h4>
                  <p data-testid="view-user-avatar" className="break-all text-sm">
                    {selectedUser.avatar || "—"}
                  </p>
                </div>
              </div>

              {/* Preferences */}
              <div className="space-y-2">
                <h4 className="font-semibold">Preferences</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
                  <div>Profile: {selectedUser.preferences?.privacy?.profileVisibility || "public"}</div>
                  <div>Data sharing: {selectedUser.preferences?.privacy?.dataSharing ? "Yes" : "No"}</div>
                  <div>Email notif: {selectedUser.preferences?.notifications?.email ? "On" : "Off"}</div>
                  <div>SMS notif: {selectedUser.preferences?.notifications?.sms ? "On" : "Off"}</div>
                  <div>Push notif: {selectedUser.preferences?.notifications?.push ? "On" : "Off"}</div>
                </div>
              </div>

              {/* Referral */}
              <div className="space-y-2">
                <h4 className="font-semibold">Referral</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
                  <div>Code: {selectedUser.referralCode || "—"}</div>
                  <div>Referred by: {selectedUser.referredBy || "—"}</div>
                  <div>Rewards: {selectedUser.referralRewards ?? 0}</div>
                </div>
              </div>

              {/* Profile completion */}
              <div className="space-y-2">
                <h4 className="font-semibold">Profile Completion</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                  <div>Basic: {selectedUser.profileCompletion?.basicInfo ? "Yes" : "No"}</div>
                  <div>Contact verified: {selectedUser.profileCompletion?.contactVerified ? "Yes" : "No"}</div>
                  <div>Identity verified: {selectedUser.profileCompletion?.identityVerified ? "Yes" : "No"}</div>
                  <div>Percentage: {selectedUser.profileCompletion?.percentage ?? 0}%</div>
                </div>
              </div>

              {/* Security */}
              <div className="space-y-2">
                <h4 className="font-semibold">Security</h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
                  <div>Login attempts: {selectedUser.loginAttempts ?? 0}</div>
                  <div>Lock until: {selectedUser.lockUntil ? new Date(selectedUser.lockUntil).toLocaleString() : "—"}</div>
                  <div>Registration IP: {selectedUser.registrationIP || "—"}</div>
                  <div>Email verify attempts: {selectedUser.emailVerification?.attempts ?? 0}</div>
                  <div>Password reset attempts: {selectedUser.passwordReset?.attempts ?? 0}</div>
                </div>
              </div>

              {/* Related records */}
              <div className="space-y-2">
                <h4 className="font-semibold">Related Records</h4>
                {relatedUserLoading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                    <div data-testid="view-user-addresses-count">
                      Addresses: {relatedUserData?.addresses?.length ?? 0}
                    </div>
                    <div data-testid="view-user-orders-count">
                      Orders: {relatedUserData?.orders?.length ?? 0}
                    </div>
                    <div data-testid="view-user-notifications-count">
                      Notifications: {relatedUserData?.notifications?.length ?? 0}
                    </div>
                    <div data-testid="view-user-signin-count">
                      Sign-ins: {relatedUserData?.signin?.length ?? 0}
                    </div>
                  </div>
                )}
              </div>

              {(selectedUser.nid?.front || selectedUser.nid?.back) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold">NID Documents</h4>
                    <Badge
                      variant={selectedUser.nid?.verified ? "default" : "secondary"}
                      data-testid="view-user-nid-status"
                    >
                      {selectedUser.nid?.verified
                        ? "NID Verified"
                        : "Pending Review"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {selectedUser.nid?.front && (
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Front</p>
                        <a href={selectedUser.nid.front} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element -- NID uploads can be any host */}
                          <img
                            src={selectedUser.nid.front}
                            alt="NID Front"
                            className="h-32 w-full object-cover rounded-md border"
                          />
                        </a>
                      </div>
                    )}
                    {selectedUser.nid?.back && (
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Back</p>
                        <a href={selectedUser.nid.back} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element -- NID uploads can be any host */}
                          <img
                            src={selectedUser.nid.back}
                            alt="NID Back"
                            className="h-32 w-full object-cover rounded-md border"
                          />
                        </a>
                      </div>
                    )}
                  </div>
                  {(["super_admin", "admin", "moderator"].includes(currentUser.role)) && (
                    <div className="flex space-x-2 pt-1">
                      <Button
                        onClick={() => handleNidVerification(selectedUser, true)}
                        disabled={actionLoading || selectedUser.nid?.verified}
                        data-testid="approve-nid-btn"
                      >
                        {actionLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <UserCheck className="mr-2 h-4 w-4" />
                        )}
                        Approve
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleNidVerification(selectedUser, false)}
                        disabled={actionLoading || !selectedUser.nid?.verified}
                        data-testid="reject-nid-btn"
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Permissions Modal */}
      <Dialog open={isPermissionsModalOpen} onOpenChange={setIsPermissionsModalOpen}>
        <DialogContent className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              User Permissions — {selectedUser?.name || ""}
            </DialogTitle>
            <DialogDescription>
              Role:{" "}
              <Badge variant="outline" className="capitalize">
                {selectedUser?.role || "user"}
              </Badge>
            </DialogDescription>
          </DialogHeader>
          {selectedUser &&
            (() => {
              const perms =
                DEFAULT_PERMISSIONS[selectedUser.role as Role] || {};
              const entities = Object.keys(perms);
              if (entities.length === 0) {
                return (
                  <p className="text-sm text-muted-foreground">
                    No permissions configured for this role.
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  {entities.map((entity) => (
                    <div
                      key={entity}
                      className="flex items-center justify-between gap-4 border rounded-lg p-3"
                    >
                      <span className="font-medium capitalize">{entity}</span>
                      <div className="flex flex-wrap gap-1.5 justify-end">
                        {(["create", "read", "update", "delete"] as const).map(
                          (perm) => (
                            <Badge
                              key={perm}
                              variant={perms[entity]?.includes(perm) ? "default" : "secondary"}
                              className="capitalize"
                            >
                              {perms[entity]?.includes(perm) ? perm : "—"}
                            </Badge>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          {!selectedUser && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <AlertDialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle data-testid="delete-user-modal-title">Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this user? This action cannot be undone.
              All user data, orders, and associated information will be permanently removed.
              {selectedUser && (
                <div className="mt-2 p-2 bg-muted rounded">
                  <strong>User:</strong> {selectedUser.name} ({selectedUser.email})
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="cancel-delete-user-btn">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={actionLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="confirm-delete-user-btn"
            >
              {actionLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete User"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}