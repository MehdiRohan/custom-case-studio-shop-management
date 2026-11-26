import * as authService from '../services/auth.service.js';
import { parsePositiveIntId } from '../utils/helpers.js';
import { sendCreated, sendSuccess, asyncHandler } from '../utils/response.js';

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  return sendSuccess(res, result, 'Login successful');
});

export const verifyPin = asyncHandler(async (req, res) => {
  const result = await authService.verifyPin(req.body);
  return sendSuccess(res, result, 'PIN verified');
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user.id);
  return sendSuccess(res, user, 'Current staff profile retrieved');
});

export const changePin = asyncHandler(async (req, res) => {
  const user = await authService.changePin(req.user.id, req.body);
  return sendSuccess(res, user, 'PIN updated successfully');
});

export const listStaff = asyncHandler(async (_req, res) => {
  const staff = await authService.listStaff();
  return sendSuccess(res, staff, 'Staff list retrieved');
});

export const createStaff = asyncHandler(async (req, res) => {
  const staff = await authService.createStaff(req.body);
  return sendCreated(res, staff, 'Staff member created');
});

export const updateStaff = asyncHandler(async (req, res) => {
  const id = parsePositiveIntId(req.params.id, 'staff ID');
  const staff = await authService.updateStaff(id, req.body);
  return sendSuccess(res, staff, 'Staff member updated');
});
