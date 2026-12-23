import { usersRepository } from "./users.repository.js";
import { AppError } from "../../common/errors/app-error.js";

export const usersService = {
  async getUser(id: string) {
    const user = await usersRepository.findById(id);

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return user;
  },
};
