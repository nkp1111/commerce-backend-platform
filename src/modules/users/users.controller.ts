import type { Request, Response } from "express";
import { usersService } from "./users.service.js";

export const usersController = {
  async getUser(req: Request, res: Response) {
    const user = await usersService.getUser(req.params.id as string);

    res.status(200).json({
      success: true,
      data: user,
    });
  },
};
