import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Eye,
Globe,
Lock,
LogOut,
Plus,
Trash2,
Users,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import { formatListTime, type Room } from "../lib";
import { followerWord, memberWord } from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";

const FIELDS = actionFields<typeof Actions>();

export function RoomsView({
  token,
  onOpen,
}: {
  token: string;
  onOpen: (room: Room) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Room | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<Room | null>(null);

  const roomsQuery = useQuery({
    queryKey: ["rooms", token],
    queryFn: () => api.listRooms({ token }),
    refetchInterval: 5000,
  });

  const createRoom = useMutation({
    mutationFn: async () =>
      await api.createRoom({
        token,
        name: newName.trim(),
        description: newDesc.trim() || undefined,
        visibility: "public",
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setCreating(false);
      setNewName("");
      setNewDesc("");
      setFormError("");
      const rooms = queryClient.getQueryData<{ rooms: Room[] }>([
        "rooms",
        token,
      ]);
      const fresh = rooms?.rooms.find((r) => r.id === res.room.id);
      onOpen(
        fresh ?? {
          id: res.room.id,
          name: res.room.name,
          description: newDesc.trim() || null,
          visibility: res.room.visibility,
          ownerUserId: 0,
          ownerName: "",
          inviteCode: res.room.inviteCode,
          color: res.room.color,
          memberCount: 1,
          isMember: true,
          isOwner: true,
          isFollowing: false,
          followerCount: 0,
          lastMessage: null,
          lastMessageAt: null,
          createdAt: new Date().toISOString(),
        },
      );
    },
    onError: (e) => setFormError(e.message),
  });

  const joinRoom = useMutation({
    mutationFn: async (room: Room) =>
      await api.joinRoom({ token, roomId: room.id }),
    onSuccess: (_res, room) => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      onOpen(room);
    },
    onError: (e) => setFormError(e.message),
  });

  const leaveRoom = useMutation({
    mutationFn: async (roomId: number) =>
      await api.leaveRoom({ token, roomId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setConfirmLeave(null);
    },
  });

  const deleteRoom = useMutation({
    mutationFn: async (roomId: number) =>
      await api.deleteRoom({ token, roomId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setConfirmDelete(null);
    },
  });

  const rooms = roomsQuery.data?.rooms ?? [];
  const room = rooms[0];

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-2">
      <p className="pt-2 text-sm font-semibold leading-snug text-[var(--dim)]">
        {tu("roomsIntro")}
      </p>

      {roomsQuery.isPending && (
        <p className="py-16 text-center text-[var(--dim)]">
          {tu("loadingRoom")}
        </p>
      )}
      {roomsQuery.error && (
        <p className="py-16 text-center font-semibold text-red-500">
          {tu("roomLoadError")}
        </p>
      )}

      {roomsQuery.data && !room && (
        <div className="py-8 text-center">
          <Users
            className="mx-auto text-[var(--dim)]"
            size={44}
            strokeWidth={1.5}
          />
          <p className="mt-3 font-bold text-[var(--text)]">
            {tu("noRoomYet")}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
            {tu("noRoomText")}
          </p>
          {!creating && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 font-extrabold text-white shadow-md"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <Plus size={19} /> {tu("createRoomBtn")}
            </button>
          )}
        </div>
      )}

      {creating && !room && (
        <form
          className="glass mt-3 rounded-3xl p-4 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) {
              setFormError(tu("roomNameRequired"));
              return;
            }
            createRoom.mutate();
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-extrabold text-[var(--text)]">
              {tu("newRoom")}
            </p>
            <button
              type="button"
              aria-label={tu("closeForm")}
              onClick={() => setCreating(false)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={18} />
            </button>
          </div>
          <label
            htmlFor="room-name"
            className="mt-3 block text-sm font-bold text-[var(--text)]"
          >
            {tu("titleLabel")}
          </label>
          <input
            id="room-name"
            {...FIELDS.createRoom.name}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={tu("roomNamePh")}
            autoFocus
            className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
          />
          <label
            htmlFor="room-desc"
            className="mt-3 block text-sm font-bold text-[var(--text)]"
          >
            {tu("descOptional")}
          </label>
          <input
            id="room-desc"
            {...FIELDS.createRoom.description}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder={tu("roomDescPh")}
            className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
          />
          <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
            <Globe size={16} /> {tu("roomPublicNote")}
          </p>
          {formError && (
            <p className="mt-2 text-sm font-semibold text-red-500">
              {formError}
            </p>
          )}
          <button
            type="submit"
            disabled={createRoom.isPending}
            className="mt-3 w-full rounded-full py-2.5 font-extrabold text-white disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            {createRoom.isPending ? tu("creatingVerb") : tu("createRoomBtn")}
          </button>
        </form>
      )}

      {room && (
        <ul className="mt-3">
          <li className="glass lux-tile mb-1.5 flex items-center rounded-3xl px-3">
            <button
              type="button"
              onClick={() => onOpen(room)}
              className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
              aria-label={tu("openRoomAria", { name: room.name })}
            >
              <Avatar name={room.name} color={room.color} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="break-words font-bold leading-tight text-[var(--text)]">
                    {room.name}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-[var(--dim)]">
                    {formatListTime(room.lastMessageAt ?? room.createdAt)}
                  </span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                    style={{
                      background:
                        room.visibility === "public"
                          ? "rgba(43,138,62,0.14)"
                          : "rgba(134,46,156,0.14)",
                      color:
                        room.visibility === "public" ? "#2B8A3E" : "#862E9C",
                    }}
                  >
                    {room.visibility === "public" ? (
                      <Globe size={11} />
                    ) : (
                      <Lock size={11} />
                    )}
                    {room.visibility === "public" ? tu("publicWord") : tu("privateWord")}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--dim)]">
                    <Users size={11} /> {room.memberCount}{" "}
                    {memberWord(lang, room.memberCount)}
                  </span>
                  {room.followerCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--dim)]">
                      <Eye size={11} /> {room.followerCount}{" "}
                      {followerWord(lang, room.followerCount)}
                    </span>
                  )}
                  {room.isFollowing && (
                    <span className="text-[11px] font-bold text-[var(--accent)]">
                      {tu("youFollow")}
                    </span>
                  )}
                  {room.isOwner && (
                    <span className="text-[11px] font-bold text-[var(--dim)]">
                      {tu("yourRoom")}
                    </span>
                  )}
                  {!room.isMember && (
                    <span className="text-[11px] font-bold text-[var(--accent)]">
                      {tu("notMember")}
                    </span>
                  )}
                </span>
                <span className="block break-words text-sm leading-tight text-[var(--dim)]">
                  {room.lastMessage ??
                    room.description ??
                    tu("noMessagesFirst")}
                </span>
              </span>
            </button>
            {!room.isMember && room.visibility === "public" && (
              <button
                type="button"
                disabled={joinRoom.isPending}
                onClick={() => joinRoom.mutate(room)}
                className="ml-1 shrink-0 rounded-full px-3.5 py-2 text-sm font-extrabold text-white disabled:opacity-60"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {tu("joinVerb")}
              </button>
            )}
            {room.isMember && !room.isOwner && (
              <button
                type="button"
                aria-label={tu("leaveRoomAria", { name: room.name })}
                onClick={() => setConfirmLeave(room)}
                className="ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
              >
                <LogOut size={18} />
              </button>
            )}
            {room.isOwner && (
              <button
                type="button"
                aria-label={tu("deleteRoomAria", { name: room.name })}
                onClick={() => setConfirmDelete(room)}
                className="ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
              >
                <Trash2 size={18} />
              </button>
            )}
          </li>
        </ul>
      )}

      {formError && room && (
        <p className="mt-1 text-sm font-semibold text-red-500">{formError}</p>
      )}

      {confirmLeave && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("leaveRoomTitle")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("leaveRoomQ", { name: confirmLeave.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("leaveRoomText")}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmLeave(null)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={leaveRoom.isPending}
                onClick={() => leaveRoom.mutate(confirmLeave.id)}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("leaveVerb")}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("deleteRoomTitle")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("deleteRoomQ", { name: confirmDelete.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("deleteRoomText")}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={deleteRoom.isPending}
                onClick={() => deleteRoom.mutate(confirmDelete.id)}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
