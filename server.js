const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const users = {}; // { socket.id: username }
const userSockets = {}; // { username: socket.id }

io.on("connection", (socket) => {
  console.log("New user connected:", socket.id);

  //establishing a new user
  socket.on("set username", (username) => {
    username = username && username.trim() ? username.trim() : "Anonymous";
    users[socket.id] = username;
    userSockets[username] = socket.id;

    // automatically join the Public Chat room 
    const publicRoomName = "Public Chat";
    socket.join(publicRoomName);

    io.emit("user list", Object.values(users));

    // Send join notification only to the Public Chat room 
    io.to(publicRoomName).emit("user notification", {
      room: publicRoomName,
      message: `${username} joined the chat`,
    });
  });

  //joining the room
  socket.on("join room", (roomName) => {
    roomName = roomName.trim();
    if (roomName) {
      socket.join(roomName);
      console.log(`${users[socket.id]} joined room: ${roomName}`);
      socket.emit("room joined", roomName);
      io.to(roomName).emit("user notification", {
        room: roomName,
        message: `${users[socket.id]} joined ${roomName}`,
      });
    }
  });

  //leaving the room
  socket.on("leave room", (roomName) => {
    socket.leave(roomName);
    console.log(`${users[socket.id]} left room: ${roomName}`);
    io.to(roomName).emit("user notification", {
      room: roomName,
      message: `${users[socket.id]} left ${roomName}`,
    });
  });

  //handling the room messages
  socket.on("room message", ({ room, message }) => {
    const username = users[socket.id] || "Anonymous";
    io.to(room).emit("chat message", { username, message, room });
  });

  //for private message
  socket.on("private message", ({ to, message }) => {
    const fromUser = users[socket.id];
    const toSocketId = userSockets[to];

    if (toSocketId) {
      const roomName = [fromUser, to].sort().join("_");

      // Emit the message ONLY to the recipient's socket 
      // This prevents the sender from getting a duplicate message.
      socket.to(toSocketId).emit("chat message", {
        username: fromUser,
        message,
        room: roomName, // The 'room' is the unique ID for the private chat
        private: true,
      });
    } else {
      // This notification can be sent back just to the sender.
      socket.emit("user notification", {
        room: [fromUser, to].sort().join("_"), // Send it to the private chat context
        message: `${to} is not online`,
      });
    }
  });

  //disconnect from the chat
  socket.on("disconnect", () => {
    const username = users[socket.id];
    if (username) {
      delete userSockets[username];
      delete users[socket.id];

      io.emit("user list", Object.values(users));

      //Sending the leave notification ONLY to the Public Chat room 
      const publicRoomName = "Public Chat";
      io.to(publicRoomName).emit("user notification", {
        room: publicRoomName,
        message: `${username} left the chat`,
      });

      console.log("User disconnected:", username);
    }
  });
});

server.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});
