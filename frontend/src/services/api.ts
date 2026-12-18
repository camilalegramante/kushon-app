import { ApiError, CONNECTION_ERROR, responseMessage } from '../utils/errors';
import { logger } from '../utils/logger';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

logger.info('API Config', `API Base URL: ${API_BASE_URL}`);
logger.info('API Config', `Environment: ${import.meta.env.MODE}`);

export interface Publisher {
  id: string;
  name: string;
  country?: string;
}

export interface CreateTitleData {
  name: string;
  synopsis?: string;
  author?: string;
  genre?: string;
  publisherId: string;
  volumes: {
    number: number;
    title?: string;
  }[];
}

export interface UpdateTitleData {
  name?: string;
  synopsis?: string;
  author?: string;
  genre?: string;
  publisherId?: string;
  volumes?: { number: number; title: string }[];
  status?: 'ONGOING' | 'COMPLETED' | 'HIATUS';
}

export interface TitleResponse {
  id: string;
  name: string;
  synopsis?: string;
  author?: string;
  genre?: string;
  slug: string;
  coverImage?: string;
  status: string;
  publisherId: string;
  createdAt: string;
  updatedAt: string;
  volumes?: VolumeResponse[];
}

export interface VolumeResponse {
  id: string;
  number: number;
  title?: string;
  coverImage?: string;
  titleId: string;
  releaseAt?: string;
  createdAt: string;
  updatedAt: string;
  owned?: boolean;
}

class ApiService {
  private getToken() {
    return localStorage.getItem('token');
  }

  /** Throws an ApiError when the server cannot be reached or refuses the request. */
  private async fetchApi(endpoint: string, options: { method?: string; body?: string | FormData } = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const { method = 'GET', body } = options;
    const startTime = Date.now();

    const headers: Record<string, string> = {};
    // The browser sets the multipart Content-Type, with its boundary.
    if (!(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    logger.apiRequest(method, url, typeof body === 'string' ? JSON.parse(body) : body);

    try {
      const response = await fetch(url, { method, headers, body }).catch(() => {
        throw new ApiError(CONNECTION_ERROR);
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new ApiError(responseMessage(response.status, errorBody));
      }

      const data = await response.json();
      logger.apiResponse(method, url, response.status, Date.now() - startTime, data);
      return data;
    } catch (error) {
      logger.apiError(method, url, error);
      throw error;
    }
  }

  async getPublishers(): Promise<{ success: boolean; data: Publisher[] }> {
    return this.fetchApi('/publishers');
  }

  async createPublisher(data: { name: string; country?: string }): Promise<{ success: boolean; data: Publisher }> {
    return this.fetchApi('/publishers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getTitles(): Promise<{ success: boolean; data: TitleResponse[] }> {
    return this.fetchApi('/titles');
  }

  async getTitle(id: string): Promise<{ success: boolean; data: TitleResponse }> {
    return this.fetchApi(`/titles/${id}`);
  }

  async createTitle(formData: FormData): Promise<{ success: boolean; data: TitleResponse; message?: string }> {
    return this.fetchApi('/titles', { method: 'POST', body: formData });
  }

  async updateTitle(id: string, data: UpdateTitleData): Promise<{ success: boolean; data: TitleResponse; message?: string }> {
    return this.fetchApi(`/titles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async updateTitleWithImages(id: string, formData: FormData): Promise<{ success: boolean; data: TitleResponse; message?: string }> {
    return this.fetchApi(`/titles/${id}`, { method: 'PUT', body: formData });
  }

  async deleteTitle(id: string): Promise<{ success: boolean; message?: string }> {
    return this.fetchApi(`/titles/${id}`, {
      method: 'DELETE',
    });
  }

  async getTitleVolumes(titleId: string): Promise<{ success: boolean; data: VolumeResponse[] }> {
    return this.fetchApi(`/titles/${titleId}/volumes`);
  }

  async getUserVolumeProgress(titleId: string): Promise<{ success: boolean; data: { volumeId: string; owned: boolean }[] }> {
    return this.fetchApi(`/user/titles/${titleId}/volumes`);
  }

  async updateUserVolumeProgress(titleId: string, volumeData: { volumeId: string; owned: boolean }[]): Promise<{ success: boolean; message?: string }> {
    return this.fetchApi(`/user/titles/${titleId}/volumes`, {
      method: 'PUT',
      body: JSON.stringify({ volumes: volumeData }),
    });
  }

  async getNotificationPreference(titleId: string): Promise<{ success: boolean; data: { emailOnNewVolume: boolean } }> {
    return this.fetchApi(`/user/titles/${titleId}/notifications`);
  }

  async updateNotificationPreference(titleId: string, emailOnNewVolume: boolean): Promise<{ success: boolean; message?: string }> {
    return this.fetchApi(`/user/titles/${titleId}/notifications`, {
      method: 'PUT',
      body: JSON.stringify({ emailOnNewVolume }),
    });
  }
}

export const apiService = new ApiService();