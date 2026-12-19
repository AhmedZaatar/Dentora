import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import registerAPIs from "./controllers/apiRegister.js";
import assignContext from "./authentication/context.js";
import connect from "./models/db.js";
import { sendError, sendSuccess } from "./controllers/authentication/helper.js";
import { St_INTERNAL_SERVER_ERROR, St_NOT_FOUND, St_OK } from "../../constants/HttpStatus.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
	cors: { origin: "*" },
});

app.use(helmet());
app.use(express.json({ limit: "2mb" }));
app.use(cors());

app.locals.io = io;

if (process.env.NODE_ENV === "development") {
	app.use(express.static(path.join(process.cwd(), "public")));
}

io.on("connection", (socket) => {
	socket.on("disconnect", () => {});
});

app.get("/api/health", (req, res) => {
	return sendSuccess(res, St_OK, {
		status: "ok",
		timestamp: new Date().toISOString(),
	});
});

const startServer = async () => {
	try {
		app.locals.db = await connect();
		app.use(assignContext);
		registerAPIs(app);

		app.use((req, res) => {
			return sendError(res, St_NOT_FOUND, "المسار المطلوب غير موجود");
		});

		app.use((err, req, res, next) => {
			console.error("Unhandled error:", err);
			if (res.headersSent) return next(err);
			return sendError(res, err.status || St_INTERNAL_SERVER_ERROR, err.message || "Internal server error");
		});

		const port = Number(process.env.APP_PORT) || 3001;
		httpServer.listen(port, () => {
			console.log(`Dentora server running on http://localhost:${port}`);
		});
	} catch (err) {
		console.error("Server startup failed:", err);
		process.exit(1);
	}
};

startServer();
